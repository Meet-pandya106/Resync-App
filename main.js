const { app, BrowserWindow, shell, ipcMain, dialog, crashReporter } = require("electron");
const path = require("path");
const http = require("http");
const net = require("net");
const { fork } = require("child_process");
const DiscordRPC = require("./src/js/discord/discord.js");

const PROTOCOL = "resync";
let mainWindow;
let serverProcess = null;
let serverPort = 3000;
let hasAttemptedRestart = false;
let isQuitting = false;

// -----------------------------------------------------------------------------
// P4-T1: Crash Reporter Integration
// -----------------------------------------------------------------------------
try {
  crashReporter.start({
    productName: "Re-Sync",
    companyName: "Re-Sync Project",
    submitURL: "",
    uploadToServer: false,
    compress: true,
  });
} catch (e) {
  console.warn("[CRASH REPORTER] Initialized locally:", e.message);
}

ipcMain.handle("get-crash-path", () => {
  try {
    return app.getPath("crashDumps");
  } catch (e) {
    return "";
  }
});

// -----------------------------------------------------------------------------
// P1-T1: Dynamic Port Selection & Server Management
// -----------------------------------------------------------------------------
function findFreePort(startPort = 3000) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(startPort, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        if (startPort >= 3050) return reject(new Error("No free port in range 3000-3050"));
        resolve(findFreePort(startPort + 1));
      } else {
        reject(err);
      }
    });
  });
}

function pollServerHealth(port, timeoutMs = 15000) {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/health`, (res) => {
        if (res.statusCode === 200) {
          resolve(true);
        } else {
          retry();
        }
      });
      req.on("error", () => retry());
      req.end();
    };

    const retry = () => {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(`Server failed to start on port ${port} within ${timeoutMs / 1000}s`));
      } else {
        setTimeout(check, 250);
      }
    };

    check();
  });
}

function spawnServer(port) {
  const serverPath = path.join(__dirname, "src", "server.js");

  const env = Object.assign({}, process.env, {
    PORT: String(port),
    NODE_ENV: app.isPackaged ? "production" : (process.env.NODE_ENV || "development"),
  });

  serverProcess = fork(serverPath, [], {
    env,
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });

  if (serverProcess.stdout) {
    serverProcess.stdout.on("data", (data) => {
      console.log(`[BACKEND]: ${data.toString().trim()}`);
    });
  }

  if (serverProcess.stderr) {
    serverProcess.stderr.on("data", (data) => {
      console.error(`[BACKEND ERR]: ${data.toString().trim()}`);
    });
  }

  serverProcess.on("exit", (code, signal) => {
    console.warn(`[BACKEND] Server exited with code ${code}, signal ${signal}`);
    serverProcess = null;

    if (!isQuitting) {
      if (!hasAttemptedRestart) {
        hasAttemptedRestart = true;
        console.warn("[BACKEND] Attempting automatic backend restart...");
        spawnServer(port);
      } else {
        dialog.showErrorBox(
          "Re-Sync Backend Failure",
          "The internal microservice crashed and could not recover automatically. Please restart Re-Sync."
        );
      }
    }
  });
}

ipcMain.handle("get-server-port", () => serverPort);

// ---- Single Instance Lock ----
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (event, argv) => {
    const url = argv.find((arg) => arg.startsWith(`${PROTOCOL}://`));
    if (url) handleAuthCallback(url);

    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: "#0a0a0a",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "src", "index.html"));

  // P1-T2 companion: will-navigate guard
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // SEC-VULN-006: Hardened Window Open Handler (Deny all non-web protocols)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        shell.openExternal(url);
      } else {
        console.warn(`[SECURITY BLOCKED] Disallowed protocol navigation attempt: ${parsed.protocol}`);
      }
    } catch (e) {
      console.warn(`[SECURITY BLOCKED] Malformed window open URL: ${url}`);
    }
    return { action: "deny" };
  });
}

// Custom protocol registration
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [
      path.resolve(process.argv[1]),
    ]);
  }
} else {
  app.setAsDefaultProtocolClient(PROTOCOL);
}

app.on("open-url", (event, url) => {
  event.preventDefault();
  handleAuthCallback(url);
});

function handleAuthCallback(url) {
  if (!mainWindow) return;
  mainWindow.webContents.send("auth-callback", url);
  mainWindow.show();
  mainWindow.focus();
}

// SEC-VULN-006: Hardened IPC open-external Handler
ipcMain.handle("open-external", (event, rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") {
    console.warn("[SECURITY BLOCKED] open-external called with empty or invalid payload.");
    return false;
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      shell.openExternal(rawUrl);
      return true;
    }
    console.warn(`[SECURITY BLOCKED] Disallowed scheme passed to open-external: ${parsed.protocol}`);
    return false;
  } catch (err) {
    console.warn(`[SECURITY BLOCKED] Malformed URI string passed to open-external: ${rawUrl}`);
    return false;
  }
});

// IPC listener for dynamic Discord presence updates from renderer
ipcMain.on("discord-update", (event, data) => {
  try {
    if (DiscordRPC && typeof DiscordRPC.setActivity === "function") {
      DiscordRPC.setActivity(data);
    }
  } catch (err) {
    console.warn("[MAIN] Failed to handle discord-update:", err.message);
  }
});

// App Lifecycle
app.whenReady().then(async () => {
  try {
    serverPort = await findFreePort(3000);
    console.log(`[MAIN] Initializing backend process on dynamic port ${serverPort}...`);
    spawnServer(serverPort);

    await pollServerHealth(serverPort, 15000);
    console.log(`[MAIN] Backend service online and responsive.`);
  } catch (err) {
    console.error("[MAIN ERROR] Backend initialization failed:", err.message);
  }

  createWindow();

  // M2: Wrap Discord RPC in try/catch
  try {
    DiscordRPC.startRPC();
  } catch (err) {
    console.warn("[DISCORD RPC] Skipped or failed to start:", err.message);
  }

  const url = process.argv.find((arg) => arg.startsWith(`${PROTOCOL}://`));
  if (url) {
    mainWindow.webContents.once("did-finish-load", () => handleAuthCallback(url));
  }
});

app.on("before-quit", () => {
  isQuitting = true;
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch (e) {}
    serverProcess = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
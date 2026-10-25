const { app, BrowserWindow, shell, ipcMain, dialog, crashReporter, Menu } = require("electron");
const path = require("path");
const http = require("http");
const net = require("net");
const { fork, execSync } = require("child_process");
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
    srv.listen(startPort, "127.0.0.1", () => {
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

  const forkOptions = {
    env,
    execArgv: ["--max-http-header-size=65536"],
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  };

  // Runtime Compatibility: If host system provides modern Node.js >= 22, route server execution to host Node
  // to eliminate embedded Electron v20 deprecation warnings with modern SDKs (e.g. @supabase/supabase-js).
  try {
    const nodeVer = execSync("node -v", { encoding: "utf8" }).trim();
    const major = parseInt((nodeVer.match(/^v(\d+)/) || [])[1] || "0", 10);
    if (major >= 22) {
      forkOptions.execPath = "node";
    }
  } catch (e) {
    // Fall back to default Electron embedded runtime
  }

  serverProcess = fork(serverPath, [], forkOptions);

  if (serverProcess.stdout) {
    serverProcess.stdout.on("data", (data) => {
      const msg = data.toString("utf8").trim();
      if (msg) console.log(`[BACKEND]: ${msg}`);
    });
  }

  if (serverProcess.stderr) {
    serverProcess.stderr.on("data", (data) => {
      const msg = data.toString("utf8").trim();
      if (msg) console.error(`[BACKEND ERR]: ${msg}`);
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

ipcMain.handle("get-server-port", () => {
  const isPackaged = app.isPackaged || process.env.NODE_ENV === "production";
  return isPackaged ? null : serverPort;
});

let runtimeConfiguredApiUrl = "";

ipcMain.handle("set-api-base-url", (event, rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string" || !rawUrl.trim()) {
    runtimeConfiguredApiUrl = "";
    return { success: true, url: "" };
  }
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol === "http:" || u.protocol === "https:") {
      runtimeConfiguredApiUrl = u.origin;
      console.log(`[MAIN] Runtime API base URL updated via UI: ${runtimeConfiguredApiUrl}`);
      return { success: true, url: runtimeConfiguredApiUrl };
    }
  } catch (e) {}
  return { success: false, error: "Invalid URL (must start with http:// or https://)" };
});

ipcMain.handle("get-api-base-url", () => {
  if (runtimeConfiguredApiUrl) return runtimeConfiguredApiUrl;
  const configured = process.env.RESYNC_API_BASE_URL;
  if (configured && typeof configured === "string") {
    try {
      const u = new URL(configured);
      if (u.protocol === "http:" || u.protocol === "https:") {
        return u.origin;
      }
    } catch (e) {
      console.warn("[SECURITY BLOCKED] Invalid RESYNC_API_BASE_URL:", configured);
    }
  }

  // If in development mode (not packaged), fallback to local dynamic port
  const isPackaged = app.isPackaged || process.env.NODE_ENV === "production";
  if (!isPackaged && serverPort) {
    return `http://127.0.0.1:${serverPort}`;
  }

  return "";
});

ipcMain.handle("get-backend-status", () => {
  const isPackaged = app.isPackaged || process.env.NODE_ENV === "production";
  const configured = runtimeConfiguredApiUrl || process.env.RESYNC_API_BASE_URL;
  let validUrl = "";
  if (configured && typeof configured === "string") {
    try {
      const u = new URL(configured);
      if (u.protocol === "http:" || u.protocol === "https:") {
        validUrl = u.origin;
      }
    } catch {}
  }

  const effectiveUrl = validUrl || (!isPackaged && serverPort ? `http://127.0.0.1:${serverPort}` : "");

  return {
    isPackaged,
    hasConfiguredUrl: Boolean(validUrl),
    apiUrl: effectiveUrl,
    serverPort: (!isPackaged ? serverPort : null),
  };
});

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

  // SEC-VULN-006: Hardened Window Open Handler (Allow secure payment auth popups; deny all non-web protocols)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const isBlank = url === "about:blank" || url === "" || url === "about:blank#";

    if (isBlank) {
      console.log("[WINDOW OPEN] Target: about:blank (Payment Auth Initial Frame)");
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          width: 520,
          height: 680,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
          },
        },
      };
    }

    try {
      const parsed = new URL(url);

      // Allow Razorpay checkout and bank 3DS/OTP simulation authentication popups within Electron
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        (parsed.hostname === "razorpay.com" || parsed.hostname.endsWith(".razorpay.com"))
      ) {
        console.log(`[WINDOW OPEN] Target: allowed host ${parsed.hostname}`);
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            autoHideMenuBar: true,
            width: 520,
            height: 680,
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
            },
          },
        };
      }

      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        console.log(`[WINDOW OPEN] External URL delegated to OS browser: ${parsed.hostname}`);
        shell.openExternal(url);
      } else {
        console.warn(`[SECURITY BLOCKED] Disallowed protocol navigation attempt: ${parsed.protocol}`);
      }
    } catch (e) {
      console.warn(`[SECURITY BLOCKED] Malformed window open URL: ${url}`);
    }
    return { action: "deny" };
  });

  // P1-T3: Child Window Navigation & Lifecycle Guards for Payment Authentication Popups
  mainWindow.webContents.on("did-create-window", (childWindow, { url }) => {
    console.log(`[CHILD WINDOW CREATED] Initial destination: ${url === "about:blank" || !url ? "about:blank" : "URL"}`);

    const isAllowedDestination = (targetUrl) => {
      if (!targetUrl || targetUrl === "about:blank" || targetUrl === "about:blank#") return true;
      try {
        const u = new URL(targetUrl);
        return (
          u.protocol === "https:" &&
          (u.hostname === "razorpay.com" || u.hostname.endsWith(".razorpay.com"))
        );
      } catch {
        return false;
      }
    };

    childWindow.webContents.on("will-navigate", (event, targetUrl) => {
      if (!isAllowedDestination(targetUrl)) {
        event.preventDefault();
        let safeHost = "unknown";
        try {
          safeHost = new URL(targetUrl).hostname;
        } catch {}
        console.warn(`[SECURITY BLOCKED] Untrusted child navigation blocked: ${safeHost}`);
      } else {
        try {
          const u = new URL(targetUrl);
          console.log(`[PAYMENT CHILD NAVIGATE] ${u.hostname}${u.pathname}`);
        } catch {}
      }
    });

    childWindow.webContents.on("will-redirect", (event, targetUrl) => {
      if (!isAllowedDestination(targetUrl)) {
        event.preventDefault();
        let safeHost = "unknown";
        try {
          safeHost = new URL(targetUrl).hostname;
        } catch {}
        console.warn(`[SECURITY BLOCKED] Untrusted child redirect blocked: ${safeHost}`);
      } else {
        try {
          const u = new URL(targetUrl);
          console.log(`[PAYMENT CHILD REDIRECT] ${u.hostname}${u.pathname}`);
        } catch {}
      }
    });

    childWindow.webContents.on("did-fail-load", (event, errorCode, errorDescription, validatedURL) => {
      let safeHost = "about:blank";
      try {
        safeHost = new URL(validatedURL).hostname;
      } catch {}
      console.warn(`[PAYMENT CHILD LOAD FAILED] Code: ${errorCode}, Desc: ${errorDescription}, Host: ${safeHost}`);
    });

    childWindow.webContents.on("render-process-gone", (event, details) => {
      console.warn(`[PAYMENT CHILD CRASH] Reason: ${details.reason}, Code: ${details.exitCode}`);
    });

    childWindow.on("closed", () => {
      console.log("[PAYMENT CHILD CLOSED] Payment authentication window closed.");
    });
  });

  // Windows Desktop Usability: Register Native Context Menu for text selection & editing
  mainWindow.webContents.on("context-menu", (event, params) => {
    const { editFlags, isEditable, selectionText } = params;
    const menuTemplate = [];

    if (isEditable) {
      menuTemplate.push(
        { role: "undo", enabled: editFlags.canUndo, accelerator: "CmdOrCtrl+Z" },
        { role: "redo", enabled: editFlags.canRedo, accelerator: "CmdOrCtrl+Y" },
        { type: "separator" },
        { role: "cut", enabled: editFlags.canCut, accelerator: "CmdOrCtrl+X" },
        { role: "copy", enabled: editFlags.canCopy, accelerator: "CmdOrCtrl+C" },
        { role: "paste", enabled: editFlags.canPaste, accelerator: "CmdOrCtrl+V" },
        { role: "selectAll", enabled: editFlags.canSelectAll, accelerator: "CmdOrCtrl+A" }
      );
    } else if (selectionText && selectionText.trim().length > 0) {
      menuTemplate.push(
        { role: "copy", enabled: editFlags.canCopy, accelerator: "CmdOrCtrl+C" },
        { type: "separator" },
        { role: "selectAll", enabled: editFlags.canSelectAll, accelerator: "CmdOrCtrl+A" }
      );
    }

    if (menuTemplate.length > 0) {
      const menu = Menu.buildFromTemplate(menuTemplate);
      menu.popup({ window: mainWindow });
    }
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
  // Clear any bloated session cookies for loopback / local origins to prevent header overflow
  try {
    const { session } = require("electron");
    if (session && session.defaultSession) {
      await session.defaultSession.clearStorageData({ storages: ["cookies"] });

      // Normalize loopback headers from Electron file:// renderer so they pass security boundary checks
      session.defaultSession.webRequest.onBeforeSendHeaders(
        { urls: ["http://localhost:*/*", "http://127.0.0.1:*/*"] },
        (details, callback) => {
          const requestHeaders = Object.assign({}, details.requestHeaders);
          if (!requestHeaders["Origin"] || requestHeaders["Origin"] === "null") {
            requestHeaders["Origin"] = `http://localhost:${serverPort || 3000}`;
          }
          if (requestHeaders["Sec-Fetch-Site"] === "cross-site") {
            requestHeaders["Sec-Fetch-Site"] = "same-origin";
          }
          callback({ requestHeaders });
        }
      );
    }
  } catch (cookieErr) {
    console.warn("[MAIN] Non-fatal session setup notice:", cookieErr.message);
  }

  const isPackaged = app.isPackaged || process.env.NODE_ENV === "production";
  if (!isPackaged) {
    try {
      serverPort = await findFreePort(3000);
      console.log(`[MAIN] Initializing local backend process on 127.0.0.1:${serverPort}...`);
      spawnServer(serverPort);

      await pollServerHealth(serverPort, 15000);
      console.log(`[MAIN] Local backend service online and responsive.`);
    } catch (err) {
      console.error("[MAIN ERROR] Local backend initialization failed:", err.message);
    }
  } else {
    console.log(`[MAIN] Standalone desktop client mode (Packaged/Production). Local backend child process will not be spawned.`);
    if (process.env.RESYNC_API_BASE_URL) {
      console.log(`[MAIN] Remote API endpoint configured: ${process.env.RESYNC_API_BASE_URL}`);
    } else {
      console.warn(`[MAIN WARNING] RESYNC_API_BASE_URL is not configured. Standalone client requires remote API configuration.`);
    }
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
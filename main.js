const { app, BrowserWindow, shell, ipcMain } = require("electron");
const path = require("path");
const DiscordRPC = require("./src/js/discord/discord.js");
const PROTOCOL = "resync";

let mainWindow;

// ---- single instance lock (required for custom protocol on Win/Linux) ----
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (event, argv) => {
    // someone tried to open a second instance — likely via resync:// link.
    // find the protocol URL in argv and forward it, then focus our window.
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

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) { 
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });
}

// ---- custom protocol registration ----
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [
      path.resolve(process.argv[1]),
    ]);
  }
} else {
  app.setAsDefaultProtocolClient(PROTOCOL);
}

// macOS: fires when the OS routes a resync:// url to the running app
app.on("open-url", (event, url) => {
  event.preventDefault();
  handleAuthCallback(url);
});

function handleAuthCallback(url) {
  if (!mainWindow) return;
  // forward the raw callback url to the renderer; renderer parses the
  // access_token / refresh_token out of the fragment and stores the session.
  mainWindow.webContents.send("auth-callback", url);
  mainWindow.show();
  mainWindow.focus();
}

// renderer asks main to open the system browser for OAuth
ipcMain.handle("open-external", (event, url) => {
  shell.openExternal(url);
});

app.whenReady().then(() => {
  createWindow();

   DiscordRPC.startRPC();
   
  // Windows/Linux: app launched fresh via resync:// link
  const url = process.argv.find((arg) => arg.startsWith(`${PROTOCOL}://`));
  if (url) {
    mainWindow.webContents.once("did-finish-load", () => handleAuthCallback(url));
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("resync", {
  platform: process.platform,
  isDesktop: true,

  // Open a URL in the system browser safely
  openExternal: (url) => ipcRenderer.invoke("open-external", url),

  // P1-T1: Expose dynamic server port to renderer
  getServerPort: () => ipcRenderer.invoke("get-server-port"),

  // Workstream A: Expose API Base URL and Backend Status
  getApiBaseUrl: () => ipcRenderer.invoke("get-api-base-url"),
  setApiBaseUrl: (url) => ipcRenderer.invoke("set-api-base-url", url),
  getBackendStatus: () => ipcRenderer.invoke("get-backend-status"),

  // P4-T1: Expose local crash dump directory path
  getCrashPath: () => ipcRenderer.invoke("get-crash-path"),

  // Listen for OAuth callback
  onAuthCallback: (callback) => {
    ipcRenderer.on("auth-callback", (event, url) => callback(url));
  },

  // -------------------------------------------------
  // Discord Rich Presence
  // -------------------------------------------------
  updateDiscordPresence: (details, state = "") => {
    ipcRenderer.send("discord-update", {
      details,
      state,
    });
  },
});
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("resync", {
  platform: process.platform,
  isDesktop: true,

  // Open a URL in the system browser
  openExternal: (url) => ipcRenderer.invoke("open-external", url),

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
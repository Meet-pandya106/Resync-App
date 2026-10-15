/**
 * Re-Sync — Unified API Client & Port Resolver (P1-T1)
 * Resolves local backend URL across dynamic ports and browser environments
 */

(function () {
  let cachedPort = null;

  async function getServerPort() {
    if (cachedPort) return cachedPort;
    if (typeof window !== "undefined" && window.resync && typeof window.resync.getServerPort === "function") {
      try {
        cachedPort = await window.resync.getServerPort();
        return cachedPort;
      } catch (e) {
        console.warn("[API CLIENT] Failed to fetch server port from IPC:", e);
      }
    }
    return 3000;
  }

  async function getApiUrl(endpoint) {
    const port = await getServerPort();
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : "/" + endpoint;
    return "http://localhost:" + port + cleanEndpoint;
  }

  window.ResyncApi = {
    getServerPort: getServerPort,
    getApiUrl: getApiUrl,
  };
})();

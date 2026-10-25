/**
 * Re-Sync — Unified API Client & Port Resolver (P1-T1)
 * Resolves local backend URL across dynamic ports and browser environments
 */

(function () {
  let cachedPort = null;
  let cachedBaseUrl = null;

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

  async function getApiBaseUrl() {
    if (cachedBaseUrl) return cachedBaseUrl;

    if (typeof window !== "undefined" && window.resync && typeof window.resync.getApiBaseUrl === "function") {
      try {
        const url = await window.resync.getApiBaseUrl();
        if (url && typeof url === "string" && url.trim()) {
          cachedBaseUrl = url.trim().replace(/\/+$/, "");
          return cachedBaseUrl;
        }
      } catch (e) {
        console.warn("[API CLIENT] Failed to fetch API base URL from IPC:", e);
      }
    }

    const port = await getServerPort();
    cachedBaseUrl = `http://127.0.0.1:${port || 3000}`;
    return cachedBaseUrl;
  }

  async function getApiUrl(endpoint) {
    const base = await getApiBaseUrl();
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : "/" + endpoint;
    return (base ? base.replace(/\/+$/, "") : "") + cleanEndpoint;
  }

  async function checkBackendStatus() {
    if (typeof window !== "undefined" && window.resync && typeof window.resync.getBackendStatus === "function") {
      try {
        return await window.resync.getBackendStatus();
      } catch (e) {
        return { isPackaged: false, hasConfiguredUrl: true, apiUrl: "http://localhost:3000" };
      }
    }
    return { isPackaged: false, hasConfiguredUrl: true, apiUrl: "http://localhost:3000" };
  }

  function showBackendConfigNotice() {
    if (typeof document === "undefined") return;
    if (document.getElementById("resync-backend-unavail-notice")) return;

    const overlay = document.createElement("div");
    overlay.id = "resync-backend-unavail-notice";
    overlay.setAttribute("style", `
      position: fixed;
      bottom: 24px;
      right: 24px;
      max-width: 440px;
      background: #0f1015;
      border: 1px solid rgba(244, 217, 0, 0.4);
      box-shadow: 0 10px 30px rgba(0,0,0,0.8), 0 0 15px rgba(244, 217, 0, 0.15);
      border-radius: 6px;
      padding: 16px 20px;
      z-index: 999999;
      font-family: 'Rajdhani', sans-serif;
      color: #ffe873;
    `);

    overlay.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <span style="font-family:'Orbitron',sans-serif;font-size:13px;font-weight:700;color:#f4d900;letter-spacing:0.05em;">
          // BACKEND SERVICE REQUIRED
        </span>
        <button id="resync-backend-dismiss-btn" style="background:none;border:none;color:#8a7d10;cursor:pointer;font-size:16px;">&times;</button>
      </div>
      <p style="font-size:13px;line-height:1.4;margin:0 0 12px 0;color:#d4cfbe;">
        Re-Sync desktop is operating in standalone mode without a configured remote backend. Set <code style="background:rgba(255,255,255,0.08);padding:2px 4px;border-radius:3px;color:#28f0d8;">RESYNC_API_BASE_URL</code> or start in development mode.
      </p>
      <div style="display:flex;gap:8px;">
        <button id="resync-backend-close-btn" style="background:rgba(244,217,0,0.15);border:1px solid #f4d900;color:#f4d900;padding:5px 12px;font-size:12px;cursor:pointer;border-radius:3px;font-weight:600;">
          ACKNOWLEDGE
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    const closeHandler = () => {
      overlay.remove();
    };
    const dismissBtn = document.getElementById("resync-backend-dismiss-btn");
    const closeBtn = document.getElementById("resync-backend-close-btn");
    if (dismissBtn) dismissBtn.addEventListener("click", closeHandler);
    if (closeBtn) closeBtn.addEventListener("click", closeHandler);
  }

  // Automatic startup check if in desktop environment
  if (typeof window !== "undefined") {
    // Patch window.fetch so requests to local backend loopback (127.0.0.1 / localhost)
    // never attach large browser cookie jars, preventing HTTP 431 errors.
    if (typeof window.fetch === "function") {
      const originalFetch = window.fetch;
      window.fetch = function (resource, init) {
        try {
          let isLoopback = false;
          if (typeof resource === "string") {
            isLoopback = resource.includes("127.0.0.1") || resource.includes("localhost") || resource.startsWith("/");
          } else if (resource && typeof resource.url === "string") {
            isLoopback = resource.url.includes("127.0.0.1") || resource.url.includes("localhost") || resource.url.startsWith("/");
          }
          if (isLoopback) {
            if (!init) {
              init = { credentials: "omit" };
            } else if (!init.credentials) {
              init.credentials = "omit";
            }
          }
        } catch (_) {}
        return originalFetch.call(this, resource, init);
      };
    }

    window.addEventListener("DOMContentLoaded", async () => {
      const status = await checkBackendStatus();
      if (status && status.isPackaged && !status.hasConfiguredUrl) {
        showBackendConfigNotice();
      }
    });
  }

  window.ResyncApi = {
    getServerPort: getServerPort,
    getApiBaseUrl: getApiBaseUrl,
    getApiUrl: getApiUrl,
    checkBackendStatus: checkBackendStatus,
    showBackendConfigNotice: showBackendConfigNotice,
  };
})();

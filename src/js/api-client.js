/**
 * Re-Sync — Unified API Client & Port Resolver (P1-T1)
 * Resolves local backend URL across dynamic ports, tunnels, and desktop environments
 */

(function () {
  let cachedPort = null;
  let cachedBaseUrl = null;

  function getStoredCustomUrl() {
    try {
      if (typeof localStorage !== "undefined") {
        const stored = localStorage.getItem("resync_custom_backend_url");
        if (stored && typeof stored === "string" && stored.trim()) {
          const u = new URL(stored.trim());
          if (u.protocol === "http:" || u.protocol === "https:") {
            return u.origin;
          }
        }
      }
    } catch (_) {}
    return null;
  }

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

    // 1. Check custom user-configured URL stored in local client state
    const storedUrl = getStoredCustomUrl();
    if (storedUrl) {
      cachedBaseUrl = storedUrl;
      if (typeof window !== "undefined" && window.resync && typeof window.resync.setApiBaseUrl === "function") {
        try {
          await window.resync.setApiBaseUrl(storedUrl);
        } catch (_) {}
      }
      return cachedBaseUrl;
    }

    // 2. Check IPC bridge from main process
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

    // 3. If served over HTTP/HTTPS (e.g. http://localhost:3000), use same-origin to avoid CORS
    if (typeof window !== "undefined" && window.location && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
      cachedBaseUrl = window.location.origin;
      return cachedBaseUrl;
    }

    // 4. Fallback to dynamic port or standard 3000 (for file:// Electron renderer)
    const port = await getServerPort();
    cachedBaseUrl = `http://127.0.0.1:${port || 3000}`;
    return cachedBaseUrl;
  }

  async function setCustomBackendUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string" || !rawUrl.trim()) {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("resync_custom_backend_url");
        }
      } catch (_) {}
      cachedBaseUrl = null;
      if (typeof window !== "undefined" && window.resync && typeof window.resync.setApiBaseUrl === "function") {
        try {
          await window.resync.setApiBaseUrl("");
        } catch (_) {}
      }
      return { success: true, url: "" };
    }

    try {
      const u = new URL(rawUrl.trim());
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return { success: false, error: "URL must begin with http:// or https://" };
      }
      const origin = u.origin;
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem("resync_custom_backend_url", origin);
        }
      } catch (_) {}
      cachedBaseUrl = origin;
      if (typeof window !== "undefined" && window.resync && typeof window.resync.setApiBaseUrl === "function") {
        try {
          await window.resync.setApiBaseUrl(origin);
        } catch (_) {}
      }
      return { success: true, url: origin };
    } catch (e) {
      return { success: false, error: "Invalid URL format" };
    }
  }

  async function getApiUrl(endpoint) {
    const base = await getApiBaseUrl();
    const cleanEndpoint = endpoint.startsWith("/") ? endpoint : "/" + endpoint;
    return (base ? base.replace(/\/+$/, "") : "") + cleanEndpoint;
  }

  async function checkBackendStatus() {
    const storedUrl = getStoredCustomUrl();
    if (storedUrl) {
      return { isPackaged: true, hasConfiguredUrl: true, apiUrl: storedUrl };
    }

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
    const existing = document.getElementById("resync-backend-unavail-notice");
    if (existing) existing.remove();

    const currentUrl = getStoredCustomUrl() || cachedBaseUrl || "";

    const overlay = document.createElement("div");
    overlay.id = "resync-backend-unavail-notice";
    overlay.setAttribute("style", `
      position: fixed;
      bottom: 24px;
      right: 24px;
      width: 440px;
      max-width: calc(100vw - 48px);
      background: #0f1015;
      border: 1px solid rgba(244, 217, 0, 0.45);
      box-shadow: 0 12px 35px rgba(0,0,0,0.9), 0 0 20px rgba(244, 217, 0, 0.2);
      border-radius: 6px;
      padding: 18px 20px;
      z-index: 999999;
      font-family: 'Rajdhani', sans-serif;
      color: #ffe873;
    `);

    overlay.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <span style="font-family:'Orbitron',sans-serif;font-size:13px;font-weight:700;color:#f4d900;letter-spacing:0.05em;">
          // BACKEND SERVICE CONFIGURATION
        </span>
        <button id="resync-backend-dismiss-btn" style="background:none;border:none;color:#8a7d10;cursor:pointer;font-size:18px;line-height:1;" title="Close">&times;</button>
      </div>
      <p style="font-size:13px;line-height:1.4;margin:0 0 10px 0;color:#d4cfbe;">
        Connect this desktop client to a live backend (e.g. Localtunnel HTTPS URL or LAN IP) to enable code evaluation, AI hints, and telemetry:
      </p>
      <div style="margin-bottom:10px;">
        <input id="resync-backend-input" type="text" value="${currentUrl.includes('127.0.0.1') ? '' : currentUrl}" 
          placeholder="e.g. https://resync-live.loca.lt" 
          style="width:100%;box-sizing:border-box;background:#181920;border:1px solid rgba(244,217,0,0.3);color:#28f0d8;padding:8px 10px;border-radius:4px;font-family:'Share Tech Mono',monospace;font-size:13px;outline:none;" />
      </div>
      <div id="resync-backend-status-msg" style="display:none;font-size:12px;margin-bottom:10px;padding:6px 10px;border-radius:4px;font-family:'Share Tech Mono',monospace;"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button id="resync-backend-connect-btn" style="background:rgba(244,217,0,0.2);border:1px solid #f4d900;color:#f4d900;padding:6px 14px;font-size:12px;cursor:pointer;border-radius:3px;font-weight:700;letter-spacing:0.05em;">
          <i data-lucide="zap"></i> CONNECT BACKEND
        </button>
        ${currentUrl && !currentUrl.includes('127.0.0.1') ? `
        <button id="resync-backend-reset-btn" style="background:none;border:1px solid #ff4d6d;color:#ff4d6d;padding:6px 10px;font-size:12px;cursor:pointer;border-radius:3px;font-weight:600;">
          RESET
        </button>` : ''}
        <button id="resync-backend-close-btn" style="background:none;border:1px solid #4a4a4a;color:#a0a0a0;padding:6px 12px;font-size:12px;cursor:pointer;border-radius:3px;font-weight:600;margin-left:auto;">
          STANDALONE MODE
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    const closeHandler = () => overlay.remove();
    const dismissBtn = document.getElementById("resync-backend-dismiss-btn");
    const closeBtn = document.getElementById("resync-backend-close-btn");
    const connectBtn = document.getElementById("resync-backend-connect-btn");
    const resetBtn = document.getElementById("resync-backend-reset-btn");
    const inputField = document.getElementById("resync-backend-input");
    const statusMsg = document.getElementById("resync-backend-status-msg");

    if (dismissBtn) dismissBtn.addEventListener("click", closeHandler);
    if (closeBtn) closeBtn.addEventListener("click", closeHandler);

    if (resetBtn) {
      resetBtn.addEventListener("click", async () => {
        await setCustomBackendUrl("");
        if (statusMsg) {
          statusMsg.style.display = "block";
          statusMsg.style.background = "rgba(255,255,255,0.06)";
          statusMsg.style.color = "#d4cfbe";
          statusMsg.innerHTML = "URL reset to local defaults.";
        }
        setTimeout(closeHandler, 600);
      });
    }

    if (connectBtn && inputField) {
      connectBtn.addEventListener("click", async () => {
        const raw = inputField.value.trim();
        if (!raw) {
          if (statusMsg) {
            statusMsg.style.display = "block";
            statusMsg.style.background = "rgba(255, 77, 109, 0.15)";
            statusMsg.style.color = "#ff4d6d";
            statusMsg.innerHTML = "Please enter a valid URL (e.g. https://xxx.loca.lt)";
          }
          return;
        }

        let targetUrl = raw;
        if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
          targetUrl = "https://" + targetUrl;
        }

        try {
          const u = new URL(targetUrl);
          targetUrl = u.origin;
        } catch (e) {
          if (statusMsg) {
            statusMsg.style.display = "block";
            statusMsg.style.background = "rgba(255, 77, 109, 0.15)";
            statusMsg.style.color = "#ff4d6d";
            statusMsg.innerHTML = "Invalid URL format.";
          }
          return;
        }

        if (statusMsg) {
          statusMsg.style.display = "block";
          statusMsg.style.background = "rgba(244, 217, 0, 0.1)";
          statusMsg.style.color = "#ffe873";
          statusMsg.innerHTML = '<i data-lucide="loader"></i> Testing connection to /health...';
        }

        connectBtn.disabled = true;

        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 4500);

          const res = await fetch(targetUrl + "/health", {
            signal: controller.signal,
            credentials: "omit",
            headers: { "Bypass-Tunnel-Reminder": "true" }
          });
          clearTimeout(timeoutId);

          if (res.ok) {
            await setCustomBackendUrl(targetUrl);
            statusMsg.style.background = "rgba(40, 240, 216, 0.15)";
            statusMsg.style.color = "#28f0d8";
            statusMsg.innerHTML = '<i data-lucide="check-circle-2"></i> Connected to backend successfully!';
            setTimeout(closeHandler, 800);
          } else {
            throw new Error(`Server returned HTTP ${res.status}`);
          }
        } catch (err) {
          statusMsg.style.background = "rgba(255, 180, 50, 0.15)";
          statusMsg.style.color = "#ffb432";
          statusMsg.innerHTML = `<i data-lucide="alert-triangle"></i> Notice: Ping /health failed (${err.message || 'Timeout'}).<br><a id="resync-save-anyway-link" style="color:#28f0d8;text-decoration:underline;cursor:pointer;display:inline-block;margin-top:4px;">Save URL anyway</a>`;
          
          const saveAnyway = document.getElementById("resync-save-anyway-link");
          if (saveAnyway) {
            saveAnyway.onclick = async () => {
              await setCustomBackendUrl(targetUrl);
              statusMsg.innerHTML = '<i data-lucide="check-circle-2"></i> Saved custom backend URL.';
              setTimeout(closeHandler, 600);
            };
          }
        } finally {
          connectBtn.disabled = false;
        }
      });
    }
  }

  // Automatic startup check if in desktop environment
  if (typeof window !== "undefined") {
    // Patch window.fetch so requests to local backend loopback (127.0.0.1 / localhost)
    // never attach large browser cookie jars, and tunnels receive bypass headers.
    if (typeof window.fetch === "function") {
      const originalFetch = window.fetch;
      window.fetch = function (resource, init) {
        init = init || {};
        try {
          let targetStr = "";
          if (typeof resource === "string") {
            targetStr = resource;
          } else if (resource && typeof resource.url === "string") {
            targetStr = resource.url;
          }

          const isLoopback = targetStr.includes("127.0.0.1") || targetStr.includes("localhost") || targetStr.startsWith("/");
          if (isLoopback) {
            if (!init.credentials) {
              init.credentials = "omit";
            }
          }

          // Inject tunnel reminder bypass header ONLY for Localtunnel / custom tunnel URLs
          const isTunnel = targetStr.includes(".loca.lt") || (getStoredCustomUrl() && targetStr.startsWith(getStoredCustomUrl()) && !isLoopback);
          if (isTunnel) {
            if (!init.headers) {
              init.headers = { "Bypass-Tunnel-Reminder": "true" };
            } else if (init.headers instanceof Headers) {
              init.headers.set("Bypass-Tunnel-Reminder", "true");
            } else if (typeof init.headers === "object") {
              init.headers["Bypass-Tunnel-Reminder"] = "true";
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
    setCustomBackendUrl: setCustomBackendUrl,
    getStoredCustomUrl: getStoredCustomUrl,
    getApiUrl: getApiUrl,
    checkBackendStatus: checkBackendStatus,
    showBackendConfigNotice: showBackendConfigNotice,
  };
})();

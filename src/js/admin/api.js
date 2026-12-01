/**
 * Re-Sync Admin Client API Wrapper
 * Attaches fresh JWT token per request, maps structured errors, and handles step-up MFA.
 */

class AdminApiClient {
  constructor() {
    this.baseUrl = "/api/admin";
    this.port = null;
    this.baseOrigin = null;
  }

  async getPort() {
    if (this.port) return this.port;
    if (window.resync && typeof window.resync.getServerPort === "function") {
      try {
        this.port = await window.resync.getServerPort();
      } catch {
        this.port = Number(window.location?.port) || 3000;
      }
    } else {
      this.port = Number(window.location?.port) || 3000;
    }
    return this.port;
  }

  async getBaseOrigin() {
    if (this.baseOrigin) return this.baseOrigin;
    if (window.ResyncApi && typeof window.ResyncApi.getApiBaseUrl === "function") {
      try {
        this.baseOrigin = await window.ResyncApi.getApiBaseUrl();
        if (this.baseOrigin) return this.baseOrigin;
      } catch {}
    }
    if (window.resync && typeof window.resync.getApiBaseUrl === "function") {
      try {
        const url = await window.resync.getApiBaseUrl();
        if (url) {
          this.baseOrigin = url;
          return this.baseOrigin;
        }
      } catch {}
    }
    if (window.location && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
      this.baseOrigin = window.location.origin;
      return this.baseOrigin;
    }
    const port = await this.getPort();
    this.baseOrigin = `http://localhost:${port || 3000}`;
    return this.baseOrigin;
  }

  async getFreshToken() {
    // 1. Try ResyncAuth helper
    if (window.ResyncAuth && typeof window.ResyncAuth.getValidSession === "function") {
      try {
        const session = await window.ResyncAuth.getValidSession();
        if (session && session.access_token) return session.access_token;
      } catch {}
    }
    // 2. Try Supabase Auth client session
    if (window.supabaseClient && window.supabaseClient.auth) {
      try {
        const { data } = await window.supabaseClient.auth.getSession();
        if (data?.session?.access_token) return data.session.access_token;
      } catch {}
    }
    // 3. Fallback to localStorage session token
    try {
      const raw = localStorage.getItem("resync_supabase_session");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.access_token) return parsed.access_token;
      }
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
          const parsed = JSON.parse(localStorage.getItem(key));
          return parsed.access_token || parsed.token || null;
        }
      }
    } catch {}
    return null;
  }

  async request(path, options = {}) {
    const port = await this.getPort();
    const token = await this.getFreshToken();

    const headers = {
      Accept: "application/json",
      "X-Resync-Client": "desktop",
      ...(options.headers || {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    if (options.body && typeof options.body === "object" && !(options.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(options.body);
    }

    const baseOrigin = await this.getBaseOrigin();
    const cleanPath = path.startsWith("/") ? path : "/" + path;
    const url = `${baseOrigin}${this.baseUrl}${cleanPath}`;

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      let json = null;
      try {
        json = await response.json();
      } catch {
        json = { error: "PARSE_ERROR", message: "Invalid JSON response from server" };
      }

      if (!response.ok) {
        return {
          ok: false,
          status: response.status,
          error: json.error || `HTTP_${response.status}`,
          message: json.message || "An unexpected error occurred",
          data: json,
        };
      }

      return {
        ok: true,
        status: response.status,
        data: json,
      };
    } catch (netErr) {
      return {
        ok: false,
        status: 0,
        error: "NETWORK_ERROR",
        message: `Network communication failure: ${netErr.message}`,
        data: null,
      };
    }
  }

  // Convenience methods
  get(path) {
    return this.request(path, { method: "GET" });
  }

  post(path, body) {
    return this.request(path, { method: "POST", body });
  }

  put(path, body) {
    return this.request(path, { method: "PUT", body });
  }

  delete(path) {
    return this.request(path, { method: "DELETE" });
  }
}

window.adminApi = new AdminApiClient();

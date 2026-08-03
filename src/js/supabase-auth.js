/*
 * Re-Sync — Supabase auth (plain REST, no SDK)
 * Loaded via <script src="js/supabase-auth.js"></script> on any page
 * that needs auth state (menu.html, login.html, initialize.html, etc).
 */
(function (global) {
  "use strict";

  const SUPABASE_URL = "https://uelikouhbyiflbohnyrv.supabase.co";
  const SUPABASE_ANON_KEY =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVlbGlrb3VoYnlpZmxib2hueXJ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzNzUyNDUsImV4cCI6MjEwMDk1MTI0NX0.jIwZSQC0JUvFIVEPJ4QcnP37AQPg0Q0WK1tX3IVFHs8";

  const SESSION_KEY = "resync_supabase_session";
  const REDIRECT_TO = "resync://auth-callback";

  // ---------------- session storage ----------------

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function isExpired(session) {
    if (!session || !session.expires_at) return true;
    // expires_at is unix seconds; refresh a bit early (60s buffer)
    return Date.now() / 1000 > session.expires_at - 60;
  }

  // ---------------- OAuth kickoff ----------------

  function signInWithProvider(provider) {
    const url =
      SUPABASE_URL +
      "/auth/v1/authorize?provider=" +
      encodeURIComponent(provider) +
      "&redirect_to=" +
      encodeURIComponent(REDIRECT_TO);

    if (global.resync && global.resync.openExternal) {
      global.resync.openExternal(url);
    } else {
      // fallback for testing in a plain browser tab
      window.open(url, "_blank");
    }
  }

  // ---------------- callback parsing ----------------

  // resync://auth-callback#access_token=...&refresh_token=...&expires_in=...&token_type=bearer
  function parseCallbackUrl(rawUrl) {
    const hashIndex = rawUrl.indexOf("#");
    if (hashIndex === -1) return null;

    const fragment = rawUrl.slice(hashIndex + 1);
    const params = new URLSearchParams(fragment);

    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    const expires_in = params.get("expires_in");
    const error = params.get("error_description") || params.get("error");

    if (error) {
      return { error };
    }

    if (!access_token) return null;

    return {
      access_token: access_token,
      refresh_token: refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + parseInt(expires_in || "3600", 10),
    };
  }

  // call this once on app start (main.js forwards resync:// urls here)
  function listenForAuthCallback(onResult) {
    if (!(global.resync && global.resync.onAuthCallback)) return;

    global.resync.onAuthCallback(function (rawUrl) {
      const result = parseCallbackUrl(rawUrl);

      if (!result) {
        onResult({ ok: false, error: "No token found in callback." });
        return;
      }
      if (result.error) {
        onResult({ ok: false, error: result.error });
        return;
      }

      fetchUser(result.access_token)
        .then(function (user) {
          saveSession({
            access_token: result.access_token,
            refresh_token: result.refresh_token,
            expires_at: result.expires_at,
            user: user,
          });
          onResult({ ok: true, user: user });
        })
        .catch(function (err) {
          onResult({ ok: false, error: err.message || "Failed to fetch user." });
        });
    });
  }

  // ---------------- REST helpers ----------------

  function fetchUser(accessToken) {
    return fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + accessToken,
      },
    }).then(function (res) {
      if (!res.ok) throw new Error("Session invalid.");
      return res.json();
    });
  }

  function refreshSession(refreshToken) {
    return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    }).then(function (res) {
      if (!res.ok) throw new Error("Refresh failed.");
      return res.json();
    });
  }

  // returns a valid session (refreshing if needed) or null
  function getValidSession() {
    const session = getSession();
    if (!session) return Promise.resolve(null);

    if (!isExpired(session)) return Promise.resolve(session);

    if (!session.refresh_token) {
      clearSession();
      return Promise.resolve(null);
    }

    return refreshSession(session.refresh_token)
      .then(function (data) {
        const updated = {
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
          user: data.user || session.user,
        };
        saveSession(updated);
        return updated;
      })
      .catch(function () {
        clearSession();
        return null;
      });
  }

  function signOut() {
    const session = getSession();
    clearSession();

    if (!session || !session.access_token) return Promise.resolve();

    return fetch(SUPABASE_URL + "/auth/v1/logout", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + session.access_token,
      },
    }).catch(function () {
      // ignore network errors on logout — local session is already cleared
    });
  }

  global.ResyncAuth = {
    signInWithProvider: signInWithProvider,
    listenForAuthCallback: listenForAuthCallback,
    getValidSession: getValidSession,
    getSession: getSession,
    signOut: signOut,
  };
})(window);
/*
 * Re-Sync — Supabase Auth & Database Connectivity (REST API + Local Fallback)
 * Handles OAuth, Email/Password signin/signup, guest operator authorization,
 * session persistence, and progress synchronization.
 */
(function (global) {
  "use strict";

  const SUPABASE_URL = "https://uelikouhbyiflbohnyrv.supabase.co";
  const SUPABASE_ANON_KEY =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVlbGlrb3VoYnlpZmxib2hueXJ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzNzUyNDUsImV4cCI6MjEwMDk1MTI0NX0.jIwZSQC0JUvFIVEPJ4QcnP37AQPg0Q0WK1tX3IVFHs8";

  const SESSION_KEY = "resync_supabase_session";
  const REDIRECT_TO = "resync://auth-callback";
  const DB_PREFIX = "resync_db_";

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
      window.open(url, "_blank");
    }
  }

  // ---------------- Email / Password Auth ----------------

  function signInWithPassword(email, password) {
    return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: email.trim(), password: password }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) {
            throw new Error(data.error_description || data.msg || data.message || "Invalid credentials.");
          }
          const session = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
            user: data.user,
          };
          saveSession(session);
          return { ok: true, session: session, user: data.user };
        });
      })
      .catch(function (err) {
        return { ok: false, error: err.message || "Sign-in failed." };
      });
  }

  function signUpWithPassword(email, password, displayName) {
    return fetch(SUPABASE_URL + "/auth/v1/signup", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email.trim(),
        password: password,
        data: {
          full_name: displayName || email.split("@")[0],
          user_name: displayName || email.split("@")[0],
          created_at: new Date().toISOString(),
        },
      }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) {
            throw new Error(data.error_description || data.msg || data.message || "Registration failed.");
          }
          if (data.access_token) {
            const session = {
              access_token: data.access_token,
              refresh_token: data.refresh_token,
              expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
              user: data.user,
            };
            saveSession(session);
            return { ok: true, session: session, user: data.user };
          }
          return {
            ok: true,
            user: data.user || data,
            message: "Account created successfully. You can now log in.",
          };
        });
      })
      .catch(function (err) {
        return { ok: false, error: err.message || "Registration failed." };
      });
  }

  // ---------------- Operator / Instant Access (Dev Only) ----------------
  // Section 6.1: Operator mode isolated from production builds

  function signInAsOperator(operatorName) {
    // SECURITY: Operator mode is strictly for local prototyping.
    // In a packaged production build process.env.NODE_ENV is 'production' and Operator mode is disabled.
    if (typeof process !== "undefined" && process.env && process.env.NODE_ENV === "production") {
      console.warn("Operator mode is disabled in production builds.");
      return Promise.resolve({ ok: false, error: "Operator mode is disabled in production builds." });
    }

    // Dev only — only activate if a specific local dev flag is set in localStorage
    if (!localStorage.getItem("__resync_dev_operator_enabled")) {
      console.warn("Operator mode requires __resync_dev_operator_enabled flag in development.");
      return Promise.resolve({
        ok: false,
        error: "Operator mode is disabled. Enable __resync_dev_operator_enabled in localStorage to use in development."
      });
    }

    const name = (operatorName && operatorName.trim()) || "Operator-" + Math.floor(1000 + Math.random() * 9000);
    const mockUser = {
      id: "op-" + btoa(name).replace(/=/g, "").slice(0, 12),
      email: name.toLowerCase().replace(/\s+/g, ".") + "@resync.terminal",
      user_metadata: {
        user_name: name,
        full_name: name,
        avatar_url: null,
        provider: "operator",
        clearance_level: "ALPHA-SEC-4",
        is_operator: true,
      },
      created_at: new Date().toISOString(),
    };
    const session = {
      access_token: "dev-operator-token-not-valid-in-production",
      refresh_token: "mock-op-refresh",
      expires_at: Math.floor(Date.now() / 1000) + 86400 * 30, // 30 days
      user: mockUser,
    };
    saveSession(session);
    return Promise.resolve({ ok: true, session: session, user: mockUser });
  }

  // ---------------- callback parsing ----------------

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
    if (accessToken.startsWith("mock-op-token-")) {
      const s = getSession();
      return Promise.resolve(s ? s.user : null);
    }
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
    if (refreshToken === "mock-op-refresh") {
      const s = getSession();
      if (s) {
        s.expires_at = Math.floor(Date.now() / 1000) + 86400 * 30;
        saveSession(s);
        return Promise.resolve(s);
      }
      return Promise.reject(new Error("No session"));
    }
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
          access_token: data.access_token || session.access_token,
          refresh_token: data.refresh_token || session.refresh_token,
          expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 86400),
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

    if (!session || !session.access_token || session.access_token.startsWith("mock-op-token-")) {
      return Promise.resolve();
    }

    return fetch(SUPABASE_URL + "/auth/v1/logout", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + session.access_token,
      },
    }).catch(function () {
      // local session is already cleared
    });
  }

  // ---------------- Database Connectivity & User State Sync ----------------

  function saveUserData(key, data) {
    try {
      localStorage.setItem(DB_PREFIX + key, JSON.stringify(data));
      // In background, sync to user's remote profile if authenticated
      const session = getSession();
      if (session && session.user && session.access_token && !session.access_token.startsWith("mock-op-token-")) {
        fetch(SUPABASE_URL + "/auth/v1/user", {
          method: "PUT",
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: "Bearer " + session.access_token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            data: {
              [key]: data,
              last_synced_at: new Date().toISOString(),
            },
          }),
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function getUserData(key) {
    try {
      const raw = localStorage.getItem(DB_PREFIX + key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  // M5: Supabase session state listener
  if (typeof window !== "undefined" && window.supabaseClient && window.supabaseClient.auth) {
    try {
      window.supabaseClient.auth.onAuthStateChange(function (event, session) {
        if (event === "SIGNED_OUT") {
          clearSession();
          if (!window.location.pathname.endsWith("login.html") && !window.location.pathname.endsWith("index.html")) {
            window.location.href = "login.html";
          }
        }
        if (event === "TOKEN_REFRESHED" && session) {
          saveSession(session);
        }
      });
    } catch (e) {
      console.warn("[AUTH LISTENER] Init warning:", e.message);
    }
  }

  global.ResyncAuth = {
    signInWithProvider: signInWithProvider,
    signInWithPassword: signInWithPassword,
    signUpWithPassword: signUpWithPassword,
    signInAsOperator: signInAsOperator,
    listenForAuthCallback: listenForAuthCallback,
    getValidSession: getValidSession,
    getSession: getSession,
    signOut: signOut,
    saveUserData: saveUserData,
    getUserData: getUserData,
  };
})(window);
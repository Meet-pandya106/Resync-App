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

  async function resolveIdentifier(identifier) {
    if (!identifier) return "";
    const clean = identifier.trim();
    if (clean.includes("@")) return clean;
    try {
      const url = (typeof window !== "undefined" && window.ResyncApi && typeof window.ResyncApi.getApiUrl === "function")
        ? await window.ResyncApi.getApiUrl("/api/client/resolve-identifier")
        : "http://localhost:3000/api/client/resolve-identifier";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: clean }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.email) return data.email;
      }
    } catch (e) {
      console.warn("[RESOLVE IDENTIFIER] Request warning:", e.message);
    }
    return clean;
  }

  async function signInWithPassword(identifier, password, captchaToken) {
    const targetEmail = await resolveIdentifier(identifier);
    const payload = { email: (targetEmail || identifier).trim(), password: password };
    if (captchaToken) {
      payload.gotrue_meta_security = { captcha_token: captchaToken };
    }
    return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })
      .then(function (res) {
        return res.json().then(async function (data) {
          if (!res.ok) {
            throw new Error(data.error_description || data.msg || data.message || "Invalid credentials.");
          }
          let verifiedTotp =
            data.user && Array.isArray(data.user.factors)
              ? data.user.factors.find(function (f) {
                  return f.factor_type === "totp" && f.status === "verified";
                })
              : null;

          // If /token didn't include factors array, query /user to check authoritative remote factors
          if (!verifiedTotp && data.access_token) {
            try {
              const uRes = await fetch(SUPABASE_URL + "/auth/v1/user", {
                method: "GET",
                headers: {
                  apikey: SUPABASE_ANON_KEY,
                  Authorization: "Bearer " + data.access_token,
                },
              });
              if (uRes.ok) {
                const uData = await uRes.json();
                const factors = Array.isArray(uData.factors)
                  ? uData.factors
                  : (uData.user && Array.isArray(uData.user.factors) ? uData.user.factors : []);
                if (data.user) {
                  data.user.factors = factors;
                }
                verifiedTotp = factors.find(function (f) {
                  return f.factor_type === "totp" && f.status === "verified";
                });
              }
            } catch (uErr) {
              console.warn("[AUTH SIGNIN] Factor check non-blocking:", uErr.message);
            }
          }

          const session = {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
            user: data.user,
          };
          saveSession(session);
          return {
            ok: true,
            session: session,
            user: data.user,
            mfaRequired: !!verifiedTotp,
            factorId: verifiedTotp ? verifiedTotp.id : null,
          };
        });
      })
      .catch(function (err) {
        return { ok: false, error: err.message || "Sign-in failed." };
      });
  }

  function signUpWithPassword(email, password, displayName, captchaToken) {
    const payload = {
      email: email.trim(),
      password: password,
      data: {
        full_name: displayName || email.split("@")[0],
        user_name: displayName || email.split("@")[0],
        created_at: new Date().toISOString(),
      },
    };
    if (captchaToken) {
      payload.gotrue_meta_security = { captcha_token: captchaToken };
    }
    return fetch(SUPABASE_URL + "/auth/v1/signup", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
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

  // ---------------- Password Management & Recovery (Anti-Enumeration) ----------------

  function resetPasswordForEmail(email, captchaToken) {
    if (!email || !email.trim()) {
      return Promise.resolve({ ok: false, error: "Email address is required." });
    }
    const payload = {
      email: email.trim(),
      redirect_to: REDIRECT_TO,
    };
    if (captchaToken) {
      payload.gotrue_meta_security = { captcha_token: captchaToken };
    }
    return fetch(SUPABASE_URL + "/auth/v1/recover", {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })
      .then(function () {
        // Enforce anti-enumeration: always return a neutral success message regardless of user existence
        return {
          ok: true,
          message: "If an account exists for this email, password recovery instructions have been dispatched.",
        };
      })
      .catch(function () {
        return {
          ok: true,
          message: "If an account exists for this email, password recovery instructions have been dispatched.",
        };
      });
  }

  function updateUserPassword(newPassword) {
    if (!newPassword || newPassword.length < 8) {
      return Promise.resolve({ ok: false, error: "Password must be at least 8 characters long." });
    }
    return getValidSession().then(function (session) {
      if (!session || !session.access_token) {
        return { ok: false, error: "Authentication required to update password." };
      }
      return fetch(SUPABASE_URL + "/auth/v1/user", {
        method: "PUT",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: newPassword }),
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) {
              throw new Error(data.error_description || data.msg || data.message || "Failed to update password.");
            }
            return { ok: true, message: "Password updated successfully." };
          });
        })
        .catch(function (err) {
          return { ok: false, error: err.message || "Password update failed." };
        });
    });
  }

  // ---------------- TOTP Multi-Factor Authentication (Native Supabase MFA) ----------------

  function decodeTokenPayload(token) {
    try {
      const parts = token.split(".");
      if (parts.length === 3) {
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
        const jsonPayload = decodeURIComponent(
          atob(base64)
            .split("")
            .map(function (c) {
              return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
            })
            .join("")
        );
        return JSON.parse(jsonPayload);
      }
    } catch (e) {
      // ignore
    }
    return null;
  }

  function getAssuranceLevel() {
    const session = getSession();
    if (!session || !session.access_token) return "aal0";
    if (session.access_token.startsWith("dev-operator-") || session.access_token.startsWith("mock-")) {
      return "aal1";
    }
    // If local user has factors array and there are no verified factors, AAL is aal1
    if (session.user && Array.isArray(session.user.factors)) {
      const hasVerified = session.user.factors.some(function (f) {
        return f.status === "verified";
      });
      if (!hasVerified) return "aal1";
    }
    const payload = decodeTokenPayload(session.access_token);
    return payload && payload.aal ? payload.aal : "aal1";
  }

  function enrollMfaTotp(friendlyName) {
    return getValidSession().then(async function (session) {
      if (!session || !session.access_token) {
        return { ok: false, error: "Authentication required to configure MFA." };
      }

      // Proactively clean up any unverified TOTP factors to avoid factor accumulation
      try {
        const factorsRes = await getMfaFactors();
        if (factorsRes && factorsRes.totpFactors) {
          const unverified = factorsRes.totpFactors.filter(function (f) {
            return f.status === "unverified";
          });
          for (let i = 0; i < unverified.length; i++) {
            await unenrollMfa(unverified[i].id);
          }
        }
      } catch (cleanErr) {
        console.warn("[MFA ENROLL] Unverified factors cleanup non-blocking:", cleanErr.message);
      }

      return fetch(SUPABASE_URL + "/auth/v1/factors", {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          factor_type: "totp",
          friendly_name: friendlyName || "Re-Sync Authenticator",
          issuer: "Re-Sync",
        }),
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) {
              throw new Error(data.error_description || data.msg || data.message || "MFA enrollment failed.");
            }
            return {
              ok: true,
              factorId: data.id,
              type: data.factor_type,
              totp: data.totp, // contains qr_code, secret, uri
            };
          });
        })
        .catch(function (err) {
          return { ok: false, error: err.message || "Failed to initiate MFA enrollment." };
        });
    });
  }

  function challengeAndVerifyMfa(factorId, code) {
    const cleanCode = (code || "").toString().replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      return Promise.resolve({ ok: false, error: "Enter a valid 6-digit TOTP verification code." });
    }
    return getValidSession().then(function (session) {
      if (!session || !session.access_token) {
        return { ok: false, error: "Active session required to verify MFA challenge." };
      }
      // Step 1: Create Challenge
      return fetch(SUPABASE_URL + "/auth/v1/factors/" + encodeURIComponent(factorId) + "/challenge", {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
      })
        .then(function (res) {
          return res.json().then(function (challengeData) {
            if (!res.ok) {
              throw new Error(
                challengeData.error_description || challengeData.msg || "Failed to initiate MFA challenge."
              );
            }
            const challengeId = challengeData.id;
            // Step 2: Verify Challenge with 6-digit code
            return fetch(SUPABASE_URL + "/auth/v1/factors/" + encodeURIComponent(factorId) + "/verify", {
              method: "POST",
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: "Bearer " + session.access_token,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                challenge_id: challengeId,
                code: cleanCode,
              }),
            }).then(function (vRes) {
              return vRes.json().then(function (vData) {
                if (!vRes.ok) {
                  console.warn("[MFA VERIFY ERROR]", vData);
                  throw new Error(
                    vData.error_description || vData.msg || vData.message || "Invalid authenticator code."
                  );
                }
                // When verified, Supabase returns upgraded access_token (AAL2)
                const updatedSession = {
                  access_token: vData.access_token || session.access_token,
                  refresh_token: vData.refresh_token || session.refresh_token,
                  expires_at: Math.floor(Date.now() / 1000) + (vData.expires_in || 3600),
                  user: vData.user || session.user,
                };
                saveSession(updatedSession);
                return {
                  ok: true,
                  session: updatedSession,
                  user: updatedSession.user,
                  assuranceLevel: "aal2",
                };
              });
            });
          });
        })
        .catch(function (err) {
          return { ok: false, error: err.message || "MFA verification failed." };
        });
    });
  }

  function getMfaFactors() {
    return getValidSession().then(function (session) {
      if (!session || !session.access_token) {
        return { ok: false, error: "Active session required." };
      }
      return fetch(SUPABASE_URL + "/auth/v1/user", {
        method: "GET",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: "Bearer " + session.access_token,
        },
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) {
              throw new Error(data.error_description || data.msg || "Failed to list factors.");
            }
            // Authoritative remote factors from Supabase
            const remoteFactors = Array.isArray(data.factors)
              ? data.factors
              : (data.user && Array.isArray(data.user.factors) ? data.user.factors : []);

            // Synchronize authoritative remote factors into local session
            if (session.user) {
              session.user.factors = remoteFactors;
              saveSession(session);
            }

            return {
              ok: true,
              factors: remoteFactors,
              totpFactors: remoteFactors.filter(function (f) {
                return f.factor_type === "totp";
              }),
            };
          });
        })
        .catch(function (err) {
          console.warn("[MFA FACTORS] Remote fetch failed, using local cache:", err.message);
          const fallbackFactors = (session.user && Array.isArray(session.user.factors) && session.user.factors) || [];
          return {
            ok: true,
            factors: fallbackFactors,
            totpFactors: fallbackFactors.filter(function (f) {
              return f.factor_type === "totp";
            }),
          };
        });
    });
  }

  function unenrollMfa(factorId) {
    if (!factorId) return Promise.resolve({ ok: false, error: "Factor ID required." });
    return getValidSession().then(async function (session) {
      if (!session || !session.access_token) {
        return { ok: false, error: "Active session required." };
      }

      let res;
      try {
        res = await fetch(SUPABASE_URL + "/auth/v1/factors/" + encodeURIComponent(factorId), {
          method: "DELETE",
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: "Bearer " + session.access_token,
          },
        });
      } catch (networkErr) {
        return { ok: false, error: networkErr.message || "Failed to reach authentication gateway." };
      }

      let isSuccess = res.ok;
      let errorMsg = "";

      if (!res.ok) {
        const data = await res.json().catch(function () { return {}; });
        errorMsg = data.error_description || data.msg || data.message || "Failed to unenroll factor.";
        // Idempotency: If factor is 404 or "Factor not found", it was already removed on Supabase!
        if (res.status === 404 || /factor not found/i.test(errorMsg)) {
          isSuccess = true;
          errorMsg = "";
        }
      }

      if (isSuccess) {
        // 1. Immediately purge factor from local session
        if (session.user && Array.isArray(session.user.factors)) {
          session.user.factors = session.user.factors.filter(function (f) {
            return f.id !== factorId;
          });
        } else if (session.user) {
          session.user.factors = [];
        }

        // 2. Refresh session token with GoTrue so token AAL is demoted from AAL2 to AAL1
        if (session.refresh_token && !session.access_token.startsWith("mock-") && !session.access_token.startsWith("dev-operator-")) {
          try {
            const refreshed = await refreshSession(session.refresh_token);
            if (refreshed && refreshed.access_token) {
              session.access_token = refreshed.access_token;
              session.refresh_token = refreshed.refresh_token || session.refresh_token;
              session.expires_at = Math.floor(Date.now() / 1000) + (refreshed.expires_in || 3600);
              if (refreshed.user) {
                session.user = Object.assign({}, refreshed.user);
                if (Array.isArray(session.user.factors)) {
                  session.user.factors = session.user.factors.filter(function (f) {
                    return f.id !== factorId;
                  });
                } else {
                  session.user.factors = [];
                }
              }
            }
          } catch (refErr) {
            console.warn("[MFA UNENROLL] Token refresh non-blocking:", refErr.message);
          }
        }

        saveSession(session);
        return { ok: true, message: "MFA factor successfully removed." };
      }

      return { ok: false, error: errorMsg };
    });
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
    resetPasswordForEmail: resetPasswordForEmail,
    updateUserPassword: updateUserPassword,
    enrollMfaTotp: enrollMfaTotp,
    challengeAndVerifyMfa: challengeAndVerifyMfa,
    getMfaFactors: getMfaFactors,
    unenrollMfa: unenrollMfa,
    getAssuranceLevel: getAssuranceLevel,
  };
})(window);
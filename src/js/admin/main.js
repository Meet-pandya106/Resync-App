/**
 * Re-Sync Admin Console Main Bootstrap
 * Coordinates authentication gate, MFA step-up, state panels, and router lifecycle.
 */

document.addEventListener("DOMContentLoaded", async () => {
  // 1. Initialize Design System Tokens
  if (window.ThemeManager && typeof window.ThemeManager.init === "function") {
    try {
      window.ThemeManager.init();
    } catch (e) {
      console.warn("[Admin] ThemeManager initialization fallback:", e);
    }
  }

  const stateLoading = document.getElementById("state-loading");
  const stateMfa = document.getElementById("state-mfa");
  const stateDenied = document.getElementById("state-denied");
  const stateDisabled = document.getElementById("state-disabled");
  const adminShell = document.getElementById("admin-shell");

  const mfaForm = document.getElementById("mfa-stepup-form");
  const mfaCodeInput = document.getElementById("mfa-totp-input") || document.getElementById("mfa-stepup-code");
  const mfaFeedback = document.getElementById("mfa-stepup-feedback");
  const mfaSubmitBtn = document.getElementById("mfa-stepup-submit");
  const toggleMfaEnrollBtn = document.getElementById("btn-toggle-mfa-enroll");
  const copySecretBtn = document.getElementById("copy-admin-secret-btn");

  const operatorIdEl = document.getElementById("topbar-operator-id");
  const operatorRoleEl = document.getElementById("topbar-operator-role");
  const clockEl = document.getElementById("topbar-clock");
  const refreshBtn = document.getElementById("topbar-refresh");

  const claimBtn = document.getElementById("btn-request-admin-claim");
  const claimFeedback = document.getElementById("state-denied-feedback");

  let currentEnrollingFactorId = null;

  function showState(panel) {
    [stateLoading, stateMfa, stateDenied, stateDisabled, adminShell].forEach((el) => {
      if (el) el.style.display = "none";
    });
    if (panel) {
      panel.style.display = "flex";
    }
  }

  // Live UTC Clock
  function updateClock() {
    if (clockEl) {
      const now = new Date();
      clockEl.textContent = `${now.toISOString().replace("T", " ").substring(0, 19)} UTC`;
    }
  }
  updateClock();
  setInterval(updateClock, 1000);

  // Manual View Refresh
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      if (window.adminRouter) {
        window.adminRouter.handleHashChange();
      }
    });
  }

  // In-memory session tracking (strictly no web storage per T7 security policy)
  let adminSessionActive = false;

  // Prepare or initialize MFA enrollment if needed
  async function prepareMfaStepUp() {
    const enrollPanel = document.getElementById("mfa-enroll-panel");
    const toggleBtn = document.getElementById("btn-toggle-mfa-enroll");

    if (!window.ResyncAuth) return;

    try {
      const fRes = await window.ResyncAuth.getMfaFactors();
      const hasVerifiedTotp =
        fRes &&
        fRes.ok &&
        fRes.totpFactors &&
        fRes.totpFactors.some((f) => f.status === "verified");

      if (hasVerifiedTotp) {
        if (enrollPanel) enrollPanel.style.display = "none";
        if (toggleBtn) toggleBtn.textContent = "SETUP NEW AUTHENTICATOR";
      } else {
        // Automatically start enrollment for seamless first-time onboarding
        await initiateMfaEnrollment();
      }
    } catch (err) {
      console.warn("[MFA Step-Up] Factor check error:", err.message);
    }
  }

  async function initiateMfaEnrollment() {
    const enrollPanel = document.getElementById("mfa-enroll-panel");
    const qrContainer = document.getElementById("mfa-admin-qr-container");
    const secretDisplay = document.getElementById("mfa-admin-secret-display");
    const toggleBtn = document.getElementById("btn-toggle-mfa-enroll");

    if (!window.ResyncAuth) return;

    try {
      if (enrollPanel) enrollPanel.style.display = "block";
      if (qrContainer) {
        qrContainer.replaceChildren();
        const placeholder = document.createElement("div");
        placeholder.style.color = "var(--yellow)";
        placeholder.style.fontSize = "0.85rem";
        placeholder.textContent = "Generating authenticator QR code...";
        qrContainer.appendChild(placeholder);
      }

      const res = await window.ResyncAuth.enrollMfaTotp("Re-Sync Admin Console");
      if (res && res.ok && res.totp) {
        currentEnrollingFactorId = res.factorId;
        if (secretDisplay) secretDisplay.textContent = res.totp.secret || "";

        if (qrContainer) {
          qrContainer.replaceChildren();
          const wrapper = document.createElement("div");
          wrapper.style.cssText =
            "background: #ffffff; padding: 12px; border-radius: 8px; display: inline-block; line-height: 0; box-shadow: 0 0 20px rgba(0,0,0,0.8);";

          if (res.totp.qr_code) {
            if (res.totp.qr_code.includes("<svg")) {
              const svgText = res.totp.qr_code.substring(res.totp.qr_code.indexOf("<svg"));
              const parser = new DOMParser();
              const doc = parser.parseFromString(svgText, "image/svg+xml");
              const svgEl = doc.querySelector("svg");
              if (svgEl) {
                svgEl.style.width = "170px";
                svgEl.style.height = "170px";
                svgEl.style.display = "block";
                wrapper.appendChild(svgEl);
              }
            } else if (res.totp.qr_code.startsWith("data:image/")) {
              const img = document.createElement("img");
              img.src = res.totp.qr_code;
              img.style.cssText = "display: block; width: 170px; height: 170px; margin: 0 auto;";
              img.alt = "MFA QR Code";
              wrapper.appendChild(img);
            }
          }
          qrContainer.appendChild(wrapper);
        }
        if (toggleBtn) toggleBtn.textContent = "HIDE SETUP QR";
      }
    } catch (err) {
      console.error("[MFA Enroll] Error:", err.message);
      if (qrContainer) {
        qrContainer.replaceChildren();
        const errMsg = document.createElement("div");
        errMsg.style.color = "var(--magenta)";
        errMsg.textContent = `Failed to generate QR: ${err.message}`;
        qrContainer.appendChild(errMsg);
      }
    }
  }

  if (copySecretBtn) {
    copySecretBtn.addEventListener("click", () => {
      const secret = document.getElementById("mfa-admin-secret-display")?.textContent || "";
      if (secret) {
        navigator.clipboard.writeText(secret).then(() => {
          copySecretBtn.textContent = "COPIED!";
          setTimeout(() => {
            copySecretBtn.textContent = "COPY";
          }, 2000);
        });
      }
    });
  }

  if (toggleMfaEnrollBtn) {
    toggleMfaEnrollBtn.addEventListener("click", () => {
      const enrollPanel = document.getElementById("mfa-enroll-panel");
      if (enrollPanel && enrollPanel.style.display !== "none") {
        enrollPanel.style.display = "none";
        toggleMfaEnrollBtn.textContent = "SETUP AUTHENTICATOR";
      } else {
        initiateMfaEnrollment();
      }
    });
  }

  if (claimBtn) {
    claimBtn.addEventListener("click", async () => {
      claimBtn.disabled = true;
      if (claimFeedback) {
        claimFeedback.style.display = "block";
        claimFeedback.className = "form-feedback info";
        claimFeedback.textContent = "Verifying identity & synchronizing administrator clearance...";
      }

      try {
        const token = await window.adminApi.getFreshToken();
        if (!token) {
          throw new Error("No active session found. Please log in first.");
        }

        const baseOrigin = await window.adminApi.getBaseOrigin();
        const resp = await fetch(`${baseOrigin}/api/client/claim-admin`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.message || data.error || "Claim request was rejected.");
        }

        if (claimFeedback) {
          claimFeedback.className = "form-feedback success";
          claimFeedback.textContent = "Administrative privileges synchronized! Launching console...";
        }

        setTimeout(() => {
          claimBtn.disabled = false;
          checkAdminAuth();
        }, 800);
      } catch (claimErr) {
        if (claimFeedback) {
          claimFeedback.className = "form-feedback error";
          claimFeedback.textContent = claimErr.message;
        }
        claimBtn.disabled = false;
      }
    });
  }

  // Authentication & Verification Gate
  async function checkAdminAuth() {
    showState(stateLoading);

    try {
      const res = await window.adminApi.get("/me");
      console.log("[Admin Gate Check] /me response:", res);

      if (res.ok && res.data) {
        // Enforce re-authentication on new entrance only if token does NOT already have AAL2
        if (!adminSessionActive && res.data.aal !== "aal2") {
          showState(stateMfa);
          prepareMfaStepUp();
          if (mfaCodeInput) mfaCodeInput.focus();
          return;
        }

        adminSessionActive = true;

        // Authenticated admin with active session
        if (operatorIdEl) {
          const uid = res.data.userId || "UNKNOWN";
          operatorIdEl.textContent = `OP: ${uid.substring(0, 8)}...`;
        }
        if (operatorRoleEl) {
          operatorRoleEl.textContent = `${(res.data.role || "ADMIN").toUpperCase()} // AAL2`;
        }

        showState(adminShell);
        window.adminRouter.init(document.getElementById("admin-content"));
        return;
      }

      // Handle specific gate responses
      if (res.status === 503) {
        showState(stateDisabled);
        return;
      }

      const isMfaRequired =
        res.status === 403 &&
        (res.error === "MFA_REQUIRED" ||
          res.data?.error === "MFA_REQUIRED" ||
          (typeof res.message === "string" && res.message.toLowerCase().includes("mfa required")) ||
          (typeof res.data?.message === "string" && res.data.message.toLowerCase().includes("mfa required")));

      if (isMfaRequired) {
        showState(stateMfa);
        prepareMfaStepUp();
        if (mfaCodeInput) mfaCodeInput.focus();
        return;
      }

      // Default: Access Denied (401 or non-admin 403)
      const deniedDesc = document.getElementById("state-denied-message");
      if (deniedDesc) {
        if (res.status === 401) {
          deniedDesc.textContent = "No valid authentication session detected. Please log in with operator credentials.";
        } else if (res.status === 0) {
          deniedDesc.textContent = `Backend communication failure: ${res.message || "Failed to reach local server"}`;
        } else {
          deniedDesc.textContent = `Administrative clearance required. Your identity does not possess verified operator privileges. [Diagnostics: HTTP ${res.status} - ${res.error || "UNKNOWN"}${res.message ? ": " + res.message : ""}]`;
        }
      }
      showState(stateDenied);
    } catch (err) {
      console.error("[Admin Gate] Verification exception:", err);
      const deniedDesc = document.getElementById("state-denied-message");
      if (deniedDesc) {
        deniedDesc.textContent = `Verification gate exception: ${err.message}`;
      }
      showState(stateDenied);
    }
  }

  // Handle MFA Step-Up Submission
  if (mfaForm) {
    mfaForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = mfaCodeInput ? mfaCodeInput.value.trim() : "";
      if (!/^\d{6}$/.test(code)) {
        if (mfaFeedback) {
          mfaFeedback.textContent = "Enter a valid 6-digit numeric authenticator code.";
          mfaFeedback.className = "form-feedback error";
        }
        return;
      }

      if (mfaSubmitBtn) mfaSubmitBtn.disabled = true;
      if (mfaFeedback) {
        mfaFeedback.textContent = "Verifying security token...";
        mfaFeedback.className = "form-feedback info";
      }

      try {
        if (window.ResyncAuth && typeof window.ResyncAuth.challengeAndVerifyMfa === "function") {
          let factorId = currentEnrollingFactorId;
          if (!factorId && typeof window.ResyncAuth.getMfaFactors === "function") {
            const fRes = await window.ResyncAuth.getMfaFactors();
            if (fRes.ok && fRes.factors && fRes.factors.length > 0) {
              const verifiedTotp =
                fRes.factors.find((f) => f.factor_type === "totp" && f.status === "verified") ||
                fRes.factors.find((f) => f.factor_type === "totp") ||
                fRes.factors[0];
              factorId = verifiedTotp.id;
            }
          }

          const verifyRes = await window.ResyncAuth.challengeAndVerifyMfa(factorId, code);
          if (!verifyRes.ok) {
            throw new Error(verifyRes.error || "MFA verification failed.");
          }

          if (mfaFeedback) {
            mfaFeedback.textContent = "MFA verified. Elevating session to AAL2...";
            mfaFeedback.className = "form-feedback success";
          }

          adminSessionActive = true;

          setTimeout(() => {
            if (mfaSubmitBtn) mfaSubmitBtn.disabled = false;
            checkAdminAuth();
          }, 600);
          return;
        }

        if (window.supabaseClient && window.supabaseClient.auth && window.supabaseClient.auth.mfa) {
          let factorId = currentEnrollingFactorId;
          if (!factorId) {
            const factorsRes = await window.supabaseClient.auth.mfa.listFactors();
            const totpFactor =
              factorsRes.data?.totp?.find((f) => f.status === "verified") ||
              factorsRes.data?.totp?.[0] ||
              factorsRes.data?.all?.[0];

            if (!totpFactor) {
              throw new Error("No authenticator factor found. Click 'SETUP AUTHENTICATOR' above.");
            }
            factorId = totpFactor.id;
          }

          const challengeRes = await window.supabaseClient.auth.mfa.challengeAndVerify({
            factorId: factorId,
            code: code,
          });

          if (challengeRes.error) {
            throw challengeRes.error;
          }

          if (mfaFeedback) {
            mfaFeedback.textContent = "MFA verified. Elevating session to AAL2...";
            mfaFeedback.className = "form-feedback success";
          }

          adminSessionActive = true;

          setTimeout(() => {
            if (mfaSubmitBtn) mfaSubmitBtn.disabled = false;
            checkAdminAuth();
          }, 600);
        } else {
          throw new Error("Authentication provider client unavailable.");
        }
      } catch (mfaErr) {
        if (mfaFeedback) {
          mfaFeedback.textContent = mfaErr.message || "Failed to verify authenticator code.";
          mfaFeedback.className = "form-feedback error";
        }
        if (mfaSubmitBtn) mfaSubmitBtn.disabled = false;
      }
    });
  }

  // One-time session invariant: clear admin session when exiting or unloading
  document.querySelectorAll(".btn-exit-admin, a[href='menu.html']").forEach((btn) => {
    btn.addEventListener("click", () => {
      adminSessionActive = false;
    });
  });
  window.addEventListener("beforeunload", () => {
    adminSessionActive = false;
  });

  // Run gate on boot
  await checkAdminAuth();
});

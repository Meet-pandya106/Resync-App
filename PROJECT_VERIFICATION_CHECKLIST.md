# Re-Sync Full Project Verification Checklist

**Workspace:** `c:\Resync-App`  
**Active Server Origin (during audit):** `http://127.0.0.1:3003` *(ports `3000–3002` had pre-existing processes listening)*  
**Verification Date:** `2026-12-11`  

---

## 1. Automated Test Suites & Integrity Scripts

- [x] **Master Jest Test Suite (`npm test -- --runInBand`)** — **28 / 28 suites passed, 545 / 545 tests passed** (`43.268s`).
  - *Note on boundaries:* Automated Jest HTTP/integration suites use mocked Supabase and Razorpay boundaries for offline determinism; live remote PostgreSQL RLS requires a live database test run.
- [x] **Challenge Catalog Audit (`npm run verify:catalog`)** — **24 / 24 valid challenges** across 4 tiers (`Beginner: 6/6`, `Intermediate: 6/6`, `Advanced: 6/6`, `Expert: 6/6`), 0 leaked hidden tests, calibrated `60/15/10/10/5` 100-pt rubric confirmed.
- [x] **Release ASAR Security Audit (`npm run verify:release`)** — **10 / 10 checks passed** on `release/win-unpacked/resources/app.asar` (`10.11 MB`, `1,124` entries, 0 leaked `.env`, server routes, admin code, or credentials).
- [x] **Core Entry Syntax Checks (`node --check`)** — Passed for [main.js](main.js), [preload.js](preload.js), and [src/server.js](src/server.js).

---

## 2. Host Toolchains & Polyglot Runtimes

- [x] **Node.js:** `v24.20.0` (verified)
- [x] **Python:** `3.11.15` (verified)
- [x] **Java (OpenJDK):** `25.0.4.1` Temurin (verified)
- [x] **C Compiler (GCC C17):** `16.2.0` MinGW-W64 (verified)
- [x] **C++ Compiler (G++ C++17):** `16.2.0` MinGW-W64 (verified)

---

## 3. Desktop Shell & Electron Security Boundaries

- [x] **Process Isolation ([main.js](main.js)):** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` verified.
- [x] **Navigation & Popup Lockdown ([main.js](main.js)):** `will-navigate` delegates non-`file://` URLs to `shell.openExternal()`; `setWindowOpenHandler` permits `about:blank` and `*.razorpay.com` popups with `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`.
- [x] **Preload Surface ([preload.js](preload.js)):** Audited `contextBridge.exposeInMainWorld("resync", ...)` channel list verified without exposing Node primitives.

---

## 4. Sarvam AI Socratic Mentor Integration

- [x] **Environment Configuration (`.env` & [.env.example](.env.example)):** Configured `SARVAM_API_KEY` (redacted in `.env`, gitignored) and `SARVAM_MODEL=sarvam-105b` (replaced deprecated `sarvam-m`).
- [x] **AI Routing ([src/services/ai-advisor.js](src/services/ai-advisor.js), [src/server.js](src/server.js)):** Switched upstream completions to `https://api.sarvam.ai/v1/chat/completions` using `api-subscription-key` header in non-test environments.
- [x] **Live Socratic Hint Test:** Confirmed live `sarvam-105b` query returned `available: true`, `providerCalled: true`, `compliant: true`.
- [x] **Pre-Provider Refusal Guard Test:** Confirmed prompt-injection / direct-solution demand intercepted deterministically (`providerCalled: false`, `policyEnforced: true`, `violations: ['PROMPT_INJECTION']`).

---

## 5. End-to-End Browser UI Verification (`http://127.0.0.1:3003`)

- [x] **Health Endpoint (`/health`):** Returns `HTTP 200` JSON `{"status":"ok", "payment_mode":"test"}`.
- [x] **Landing Page ([src/index.html](src/index.html)):** Loads cleanly with `0` console errors, `14/14` network requests `200 OK`, and all `10` footer links resolving properly.
- [x] **Pricing Catalog ([src/upgrade.html](src/upgrade.html)):** Loads catalog (`Specialist ₹999/mo · ₹299/wk · ₹9,990/yr`, `Architect ₹1,999/mo · ₹599/wk · ₹19,990/yr`) and dynamically updates checkout URLs.
- [x] **Payment Auth Redirect ([src/payment.html](src/payment.html)):** Unauthenticated `/payment.html?plan=specialist_monthly` preserves query params cleanly (`login.html?redirect=payment.html%3Fplan%3Dspecialist_monthly`).
- [x] **Login Gateway ([src/login.html](src/login.html)):** Removed unused `Operator ID` tab/pane; verified `Email Access` and `OAuth Gateway` (GitHub/Google) tabs, plus `Forgot Key?` auto-hiding in registration mode (`0` console errors).
- [x] **CodeSpace DAG & Evaluation ([src/scenario.html](src/scenario.html), [src/js/scenario.js](src/js/scenario.js)):**
  - [x] `NODE_01..NODE_06` cluster DAG renders cleanly; `Re-Sync` logo single-line; action bar visible without viewport clipping.
  - [x] Failing/partial starter submission returns `HTTP 200`, renders **100-PT CALIBRATED RUBRIC** (`78 / 100 PARTIAL CREDIT`, `1/3` visible, `1/2` hidden), and keeps `NODE_02..NODE_06` locked.
  - [x] Fixed `payload_sanitizer.py` submission achieves `100 / 100 SYNCED` (`3/3` visible, `2/2` hidden; `60/60`, `15/15`, `10/10`, `10/10`, `5/5`) and unlocks `NODE_02` & `NODE_03`.
  - [x] Tab switching preserves cached evaluation results and rubric card.
- [x] **Admin Portal ([src/admin.html](src/admin.html), [src/js/admin/api.js](src/js/admin/api.js)):** Targets active origin (`http://127.0.0.1:3003/api/admin/me`), `0` CSP console errors, dark-on-yellow `CLAIM / SYNC OPERATOR ROLE` button contrast verified.

---

## 6. Pending Interactive Flows Requiring Live Browser Sign-In

- [ ] **Authenticated Razorpay Checkout Modal & Post-Purchase Entitlement UI:** Requires signing into Supabase (`login.html`) in your browser session to trigger `/api/client/create-order` + Razorpay modal and view activated Specialist/Architect entitlement state. *(Server order creation & HMAC signature verification covered in Jest `payment-lifecycle.test.js` & `subscription-lifecycle.test.js`.)*
- [ ] **Authenticated AI Advisor & Chat Drawer UI in CodeSpace:** Requires an active Supabase session token on `scenario.html` to inspect live Sarvam AI responses directly inside the UI drawer. *(Backend & pre-provider guard live-tested cleanly via Node.)*
- [ ] **Authenticated Admin Portal Telemetry & Mutations:** Requires logging in as a user in `RESYNC_ADMIN_EMAILS` / `public.user_roles` (`role='admin'`) with **AAL2 TOTP MFA** verified.
- [ ] **Optional Port Cleanup (`3000–3002`):** Stop stale background Node processes listening on ports `3000–3002` (or reboot) if you want `node src/server.js` to bind back to default port `3000`.

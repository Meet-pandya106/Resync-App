# RE-SYNC — PRODUCTION READINESS AUDIT & GO-LIVE MATRIX

**Document ID:** `DOC-RESYNC-PR-007`  
**Classification:** Operational Release Readiness Assessment  
**Author:** Coordinated Senior Engineering Team  
**Date:** October 14, 2026  
**Status:** Complete & Verified Against Codebase  

---

## 1. Executive Appraisal of Release Readiness

The Re-Sync project currently possesses high-quality client security defenses (Electron context isolation, protocol navigation guards, constant-time HMAC verification, in-app notifications, and a passing 29-test regression suite). However, **it is NOT yet ready for commercial production release or public installer distribution with real payments**.

### The Distinction Between Prototype and Live Operation
- **Code Readiness:** The core client application logic and security algorithms are verified and operational.
- **Infrastructure Readiness:** The backend is currently designed to run as a local child process inside the desktop package. Distributing this build exposes service-role secrets or crashes on startup.
- **Merchant Readiness:** Live Razorpay keys require formal business registration, KYC approval, and publicly accessible compliance domains.
- **Distribution Readiness:** The Windows NSIS installer currently lacks an Authenticode code-signing certificate, meaning Windows SmartScreen will display an untrusted application warning on end-user machines.

---

## 2. Release-Readiness Matrix

### Category 1: Mandatory for Real Financial Payments (Hard Blockers)

| Requirement | Importance | Current Status | Supporting Evidence | Outstanding Work Required | Acceptance Criteria | Dependencies / External Gates |
|---|---|---|---|---|---|---|
| **Decouple Backend to Hosted Cloud** | **Critical Blocker** | **Not Implemented** | [`src/server.js:46-49`](file:///c:/Resync-App/src/server.js#L46-L49), [`main.js:86-97`](file:///c:/Resync-App/main.js#L86-L97) | Deploy `server.js` to cloud PaaS (e.g. Render/Railway); point desktop client to HTTPS URL | Desktop package contains NO service-role keys or Razorpay secrets; backend runs on cloud | Cloud hosting account (Render, Railway, or Supabase Edge) |
| **Public Razorpay Webhook Ingestion** | **Critical Blocker** | **Not Implemented** | [`src/server.js:127-198`](file:///c:/Resync-App/src/server.js#L127-L198) | Register public webhook URL on `dashboard.razorpay.com` | Webhook receives `payment.captured` events and writes entitlements to DB asynchronously | Hosted HTTPS domain |
| **Bind User Identity in Verify-Payment** | **Critical Blocker** | **Vulnerable** | [`src/server.js:344-355`](file:///c:/Resync-App/src/server.js#L344-L355) | Mount `requireAuth` on `/api/client/verify-payment`; enforce `user_id = req.user.id` | Request without valid Supabase JWT returns 401; user cannot credit another user's ID | Code fix in `server.js` |
| **Razorpay Live Merchant KYC** | **Critical Blocker** | **Unverified (External)** | Project uses test keys | Complete Razorpay business verification & bank linking | Razorpay dashboard enables live mode keys (`rzp_live_*`) | Indian business entity, PAN, GSTIN, Bank Account |
| **Switch to Live Keys in Production** | **Critical Blocker** | **Pending Merchant Gate** | `.env` uses test mode | Populate live keys into cloud backend environment variables | Test payments succeed in live sandbox mode with actual currency settlement | Merchant KYC approval |

---

### Category 2: Mandatory for Responsible Public Distribution

| Requirement | Importance | Current Status | Supporting Evidence | Outstanding Work Required | Acceptance Criteria | Dependencies / External Gates |
|---|---|---|---|---|---|---|
| **Direct URL Scenario Access Guard** | **High** | **Vulnerable** | [`src/scenario.html:1-50`](file:///c:/Resync-App/src/scenario.html#L1-L50), [`src/menu.html:866`](file:///c:/Resync-App/src/menu.html#L866) | Add server entitlement check on load in `scenario.js` | Direct navigation to `scenario.html?id=c` redirects non-paying user to `payment.html` | Code fix in `src/js/scenario.js` |
| **Wire UI Account Deletion to API** | **Medium** | **Partially Implemented** | [`src/profile.html:1203`](file:///c:/Resync-App/src/profile.html#L1203), [`src/server.js:469`](file:///c:/Resync-App/src/server.js#L469) | Update "Delete Account" button in `profile.html` to call `DELETE /api/client/account` | Clicking button permanently purges Supabase user, profile, and entitlement records | Code fix in `src/profile.html` |
| **Public Hosting of Legal Policies** | **High** | **Local HTML Only** | [`src/terms.html`](file:///c:/Resync-App/src/terms.html), [`src/privacy.html`](file:///c:/Resync-App/src/privacy.html), [`src/refund.html`](file:///c:/Resync-App/src/refund.html) | Host compliance pages on a public domain (e.g. GitHub Pages or website) | URLs accessible by public internet without running Electron app | Public web host or GitHub Pages |
| **Windows Code Signing (Authenticode)** | **Medium** | **Stub Present** | [`build/sign.js`](file:///c:/Resync-App/build/sign.js) | Acquire EV/OV Code Signing Certificate (.pfx); configure `CSC_LINK` in CI | Windows installer executes without SmartScreen "Unknown Publisher" warning | Commercial CA Certificate (\$300–\$500/year) |
| **Database Migration Tracking** | **Medium** | **Not Implemented** | Zero `.sql` files in repo | Create `supabase/migrations/` directory tracking DDL for `profiles` & `entitlements` | Database schema is reproducible from git via `supabase db push` | Supabase CLI |

---

### Category 3: Recommended Before Wider Commercial Adoption

| Requirement | Importance | Current Status | Supporting Evidence | Outstanding Work Required | Acceptance Criteria |
|---|---|---|---|---|---|
| **Persistent Global Leaderboard** | **Medium** | **Mock Data Only** | [`src/leaderboard.html:450-456`](file:///c:/Resync-App/src/leaderboard.html#L450-L456) | Create `public.leaderboard` table in Supabase; wire `leaderboard.html` to fetch real scores | Scores posted on scenario completion appear live on global leaderboard |
| **Automated Background Auto-Updater** | **Medium** | **Not Implemented** | `package.json` lacks update config | Configure `electron-updater` with GitHub Releases provider | App automatically detects new releases on startup and prompts user to update |
| **Discord RPC Dynamic Updates** | **Low** | **Partially Implemented** | [`preload.js:25`](file:///c:/Resync-App/preload.js#L25), [`main.js:250`](file:///c:/Resync-App/main.js#L250) | Add `ipcMain.on("discord-update")` handler in `main.js` | Discord profile shows current scenario and completed node status |
| **Session Inactivity Refresh Listener** | **Low** | **Inactive** | [`src/js/supabase-auth.js:359`](file:///c:/Resync-App/src/js/supabase-auth.js#L359) | Initialize `@supabase/supabase-js` in renderer or implement custom refresh loop | Expired sessions automatically refresh tokens without user re-login |
| **E2E Headless Test Suite** | **Medium** | **Unit / Mock Only** | `test/security.test.js` | Add Playwright or Spectron integration tests running real Electron instance | Automated tests verify window creation, UI rendering, and IPC round-trips |

---

### Category 4: Optional Future Enhancements

1. **True Language Compiler Sandbox:** Execute Python and C code in isolated WebAssembly runtimes (e.g., Pyodide for Python, WebAssembly Clang/Wasm3 for C) to provide real compilation output rather than regex heuristic simulation.
2. **Recurring Subscription Auto-Debit:** Integrate Razorpay Subscriptions API with e-Mandate and UPI AutoPay to enable automated monthly renewals.
3. **Multiplayer Collaborative Debugging:** Implement WebRTC or Supabase Realtime channels for dual-operator pair programming.

---

## 3. Go-Live Readiness Scorecard

| Dimension | Weight | Current Score | Required for University Demo | Required for Commercial Launch |
|---|:---:|:---:|:---:|:---:|
| **Security Architecture** | 20% | **9.0 / 10** | **PASS** (Local demo with mock keys) | **FAIL** (Must decouple secrets from client) |
| **Core Simulation Gameplay** | 20% | **9.5 / 10** | **PASS** (12 nodes fully playable) | **PASS** (Ready for end users) |
| **Authentication & Identity** | 15% | **8.5 / 10** | **PASS** (Email, OAuth, Dev mode work) | **PASS** (Supabase Auth verified) |
| **Payment Flow & Verification** | 15% | **6.5 / 10** | **PASS** (Razorpay Test Mode works locally) | **FAIL** (Webhooks blocked, unauthenticated verify) |
| **Packaging & Distribution** | 10% | **6.0 / 10** | **PASS** (Unsigned NSIS installer builds) | **FAIL** (Requires code signing certificate) |
| **Documentation & Compliance** | 10% | **9.5 / 10** | **PASS** (Academic & legal docs complete) | **PASS** (Policies written) |
| **Testing & CI/CD** | 10% | **8.5 / 10** | **PASS** (29 tests passing, CI workflow) | **PASS** (Regression suite active) |
| **OVERALL READINESS** | **100%** | **8.1 / 10 (Academic)** | **READY FOR UNIVERSITY DEMO** | **NOT READY FOR COMMERCIAL DEPLOYMENT** |

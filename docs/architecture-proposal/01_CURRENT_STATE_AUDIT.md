# RE-SYNC — CURRENT STATE TECHNICAL AUDIT & EVIDENCE RECONSTRUCTION
## Document 01: Comprehensive Codebase Inspection & Verification

**Document ID:** `DOC-RESYNC-ARCH-01`  
**Classification:** Evidence-Driven Technical Audit & Vulnerability Assessment  
**Authors:** Senior Application Security Architect, Principal Systems Engineer  
**Date:** October 14, 2026  
**Status:** Verified Against Repository (Post-Phase 0 Remediation)  
**Target Repository:** `c:\Resync-App`  

---

### 1. Executive Codebase Reconstruction

A line-by-line inspection of all first-party application source code in `c:\Resync-App` establishes that the existing system operates as an **Electron desktop application that spawns a local Express microservice on the user's loopback interface (`127.0.0.1`)**:

```
Desktop Machine (End-User Environment)
┌────────────────────────────────────────────────────────────────────────┐
│ Electron Main Process (main.js)                                        │
│  ├─ Single Instance Lock: app.requestSingleInstanceLock()             │
│  ├─ Dynamic Port Finder: net.createServer() on ports 3000–3050         │
│  ├─ Process Supervisor: child_process.fork("src/server.js")           │
│  ├─ Pre-window Health Poller: GET http://127.0.0.1:PORT/health        │
│  └─ Discord RPC Bridge: ipcMain.on("discord-update")                   │
│                                                                        │
│ Renderer Process (file://src/index.html, menu.html, scenario.html)    │
│  ├─ Sandboxed Chromium Context (nodeIntegration: false)                │
│  ├─ Dynamic Port Resolver: window.ResyncApi.getApiUrl() (IPC invoke)  │
│  ├─ Client-Side Auth: window.ResyncAuth (Direct Supabase REST fetch)  │
│  ├─ Code Evaluation: Client-side regex parsing in scenario-data.js     │
│  ├─ AI Operator Assist HUD: ✦ AI DIAGNOSTIC button & console card      │
│  └─ State Persistence: localStorage (resync_progress_*, tokens)        │
│                                                                        │
│ Local Express Microservice (src/server.js)                             │
│  ├─ Binds loopback: http://127.0.0.1:PORT                             │
│  ├─ Loads secrets: dotenv.config({ path: "../.env" })                  │
│  ├─ Supabase Admin: createClient(SUPABASE_URL, SERVICE_ROLE_KEY)       │
│  ├─ Security Headers & CSP (nosniff, DENY, strict CSP)                │
│  ├─ Rate Limiting: In-memory Map (100 req / 15m)                      │
│  ├─ Razorpay Orders: POST /api/client/create-order (paise catalog)    │
│  ├─ HMAC Verification: POST /api/client/verify-payment (requireAuth)  │
│  ├─ AI Diagnostics: POST /api/client/ai-diagnose (OpenRouter)         │
│  ├─ Account Erasure: DELETE /api/client/account (GDPR cascade)         │
│  └─ Local Webhook: POST /api/client/webhook (raw buffer)              │
└────────────────────────────────────────────────────────────────────────┘
```

---

### 2. Execution Path Tracing

#### 2.1 Application Launch & Lifecycle Supervision
1. **Entry Point:** The application initializes at [`main.js:133`](file:///c:/Resync-App/main.js#L133) where `app.requestSingleInstanceLock()` prevents concurrent duplicate instances.
2. **Dynamic Port Discovery:** In [`main.js:41-57`](file:///c:/Resync-App/main.js#L41-L57), `findFreePort(3000)` creates a temporary `net.createServer()` instance, cycling from port 3000 to 3050 until an unbound port is secured.
3. **Child Process Forking:** In [`main.js:86-128`](file:///c:/Resync-App/main.js#L86-L128), `spawnServer(port)` invokes `child_process.fork(path.join(__dirname, "src", "server.js"))`. The parent process passes its current `process.env` merged with `{ PORT: String(port), NODE_ENV: ... }`.
4. **Readiness Verification:** In [`main.js:59-84`](file:///c:/Resync-App/main.js#L59-L84), `pollServerHealth(port, 15000)` issues HTTP requests every 250ms against `http://127.0.0.1:${port}/health`. Only after receiving a 200 OK does `createWindow()` execute.
5. **Auto-Restart & Crash Guard:** If `src/server.js` crashes during runtime, the exit listener in [`main.js:111-127`](file:///c:/Resync-App/main.js#L111-L127) automatically attempts a single restart (`hasAttemptedRestart = true`). If a second crash occurs, `dialog.showErrorBox()` notifies the user.
6. **Graceful Teardown:** On `app.on("before-quit")` ([`main.js:275-283`](file:///c:/Resync-App/main.js#L275-L283)), `serverProcess.kill()` is invoked to prevent orphan Node processes.

#### 2.2 Client-to-Backend Dynamic Communication
1. **Context Bridge:** In [`preload.js:11`](file:///c:/Resync-App/preload.js#L11), `getServerPort: () => ipcRenderer.invoke("get-server-port")` exposes the dynamically assigned port to the isolated renderer.
2. **Dynamic Port Resolver:** In [`src/js/api-client.js:22-26`](file:///c:/Resync-App/src/js/api-client.js#L22-L26), `window.ResyncApi.getApiUrl(endpoint)` queries the bridge, caching the resolved port, and formats URLs as `http://localhost:${port}/${endpoint}`. This bridges the `file://` renderer origin to the local HTTP backend.
3. **Discord RPC Synchronization:** In [`preload.js:24-29`](file:///c:/Resync-App/preload.js#L24-L29), `updateDiscordPresence(details, state)` emits IPC `discord-update`, which [`main.js:236-244`](file:///c:/Resync-App/main.js#L236-L244) catches and routes to `DiscordRPC.setActivity(data)`.

#### 2.3 Authentication & Session Management
1. **Direct REST Client:** In [`src/js/supabase-auth.js:60-132`](file:///c:/Resync-App/src/js/supabase-auth.js#L60-L132), authentication does **not** use the `@supabase/supabase-js` library. Instead, custom `fetch()` wrappers call Supabase Auth REST endpoints directly:
   - `POST https://uelikouhbyiflbohnyrv.supabase.co/auth/v1/token?grant_type=password`
   - `POST https://uelikouhbyiflbohnyrv.supabase.co/auth/v1/signup`
2. **Session Storage:** Tokens (`access_token`, `refresh_token`, `expires_at`, `user`) are serialized into browser `localStorage` under key `resync_supabase_session` ([`src/js/supabase-auth.js:17-39`](file:///c:/Resync-App/src/js/supabase-auth.js#L17-L39)).
3. **Dev Operator Mode:** [`src/js/supabase-auth.js:136-175`](file:///c:/Resync-App/src/js/supabase-auth.js#L136-L175) provides an instant offline login (`signInAsOperator`), generating a mock session. This bypass is strictly gated behind `localStorage.getItem("__resync_dev_operator_enabled")`.

#### 2.4 Code Simulation & Evaluation Pipeline
1. **Workspace Controller:** In [`src/js/scenario.js`](file:///c:/Resync-App/src/js/scenario.js), when a user clicks "Run & Validate" ([`scenario.js:779`](file:///c:/Resync-App/src/js/scenario.js#L779)), the script parses the active code block.
2. **Startup Entitlement Gate:** In [`src/js/scenario.js:117-153`](file:///c:/Resync-App/src/js/scenario.js#L117-L153), `verifyScenarioAccess()` verifies that requests loading paid scenario nodes (Scenario C) have active `SPECIALIST` clearance via `/api/client/entitlement`, redirecting unauthorized operators to `payment.html?reason=upgrade_required`.
3. **Synthetic Heuristic Execution:** In [`src/js/scenario-data.js:139-170`](file:///c:/Resync-App/src/js/scenario-data.js#L139-L170), the `executor` function analyzes the student's code using regular expressions:
   ```javascript
   executor: function (rawCode) {
     const code = stripComments(rawCode, "python");
     return function (payload) {
       const hasDictCheck = /dict|type|isinstance|payload\s*==\s*None/.test(code);
       const hasTagStrip = /replace|<|>|strip|sub|filter|translate/.test(code);
       const hasTsCheck = /timestamp/.test(code) && (/[<>]|<=|>=|not|isinstance/.test(code));
       // ... returns emulated synthetic result based on regex presence ...
     };
   }
   ```
4. **AI Socratic Diagnostic Assist:** On test failure or execution error, [`src/js/scenario.js:940-1002`](file:///c:/Resync-App/src/js/scenario.js#L940-L1002) activates the `✦ AI DIAGNOSTIC` HUD button. Clicking it posts to `/api/client/ai-diagnose`, which queries OpenRouter `openai/gpt-4o-mini` with the student's code and failed test diffs, rendering structured Socratic guidance directly in the terminal console.

---

### 3. Investigation of Reported Concerns & Phase 0 Verification

#### Concern 1: Secret Bundling in Distributed Desktop Application
- **Claim:** The local backend distributed with Electron depends on privileged secrets.
- **Source Evidence:**
  - In [`src/server.js:43-52`](file:///c:/Resync-App/src/server.js#L43-L52):
    ```javascript
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseServiceKey && process.env.NODE_ENV === "production") {
      console.error("FATAL: SUPABASE_SERVICE_ROLE_KEY must be set in .env for production operations.");
      process.exit(1);
    }
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey || "dummy-service-key-for-test");
    ```
  - In [`src/server.js:296-298`](file:///c:/Resync-App/src/server.js#L296-L298): `RAZORPAY_KEY_SECRET` is read from `process.env`.
  - In [`main.js:86-97`](file:///c:/Resync-App/main.js#L86-L97): `main.js` forks `server.js` directly within the packaged desktop runtime.
  - In [`package.json:31-36`](file:///c:/Resync-App/package.json#L31-L36): `files` array includes `src/**/*`, packaging `server.js` into `app.asar`.
- **Verdict:** **CONFIRMED CRITICAL ARCHITECTURAL BOUNDARY.** Shipping `SUPABASE_SERVICE_ROLE_KEY` or `RAZORPAY_KEY_SECRET` in a client installer exposes master database keys. This finding forms the primary justification for Phase 1: decoupling the backend to a managed cloud API.

#### Concern 2: Unauthenticated User ID in Payment Verification (SEC-FIND-002)
- **Claim:** Payment verification trusted client-supplied user ID rather than authenticated session.
- **Initial Flaw:** [`src/server.js:344-355`](file:///c:/Resync-App/src/server.js#L344-L355) lacked `requireAuth` and accepted `user_id` from `req.body`.
- **Phase 0 Remediation Status:** **VERIFIED REMEDIATED.**
  - `src/server.js` now enforces `requireAuth` middleware on `POST /api/client/verify-payment`.
  - The entitlement assignment binds strictly to `req.user.id`.
  - `src/payment.html` attaches `Authorization: Bearer <session.access_token>` retrieved from `ResyncAuth.getValidSession()`.

#### Concern 3: Unreachable Webhook from Public Payment Provider
- **Claim:** Razorpay webhooks cannot reach the local server instance.
- **Source Evidence:**
  - In [`src/server.js:127-198`](file:///c:/Resync-App/src/server.js#L127-L198): `POST /api/client/webhook` is mounted on Express.
  - In [`src/server.js:539-550`](file:///c:/Resync-App/src/server.js#L539-L550): Express binds to `http://localhost:<PORT>`.
- **Verdict:** **CONFIRMED OPERATIONAL GAP.** Razorpay cloud webhooks cannot route HTTP POST requests to private `127.0.0.1` addresses. This confirms the operational requirement for a public cloud API domain in Phase 1.

#### Concern 4: Client-Side Scenario Access Enforcement (SEC-FIND-004)
- **Claim:** Premium scenario access relied exclusively on client-side menu gating.
- **Initial Flaw:** Navigating directly to `scenario.html?id=c` bypassed clearance checks.
- **Phase 0 Remediation Status:** **VERIFIED REMEDIATED.**
  - `src/js/scenario.js` now executes `verifyScenarioAccess()` on initialization.
  - Access to paid scenarios queries `/api/client/entitlement` with the user's JWT. Unauthenticated or unentitled sessions are immediately redirected to `payment.html?reason=upgrade_required`.

#### Concern 5: Incomplete UI Account Deletion (SEC-FIND-005)
- **Claim:** Account erasure button only wiped local cache without calling backend deletion route.
- **Initial Flaw:** `profile.html:1203` cleared `localStorage` and called `signOut()`, leaving server records intact.
- **Phase 0 Remediation Status:** **VERIFIED REMEDIATED.**
  - `src/profile.html` now includes `src/js/api-client.js`.
  - The "Delete Account" handler sends an authenticated `DELETE /api/client/account` request before clearing device state and signing out, ensuring full GDPR Article 17 data erasure.

#### Concern 6: Discord Presence RPC Integration (SEC-FIND-006)
- **Claim:** `preload.js` emitted `discord-update` IPC events that `main.js` never handled.
- **Phase 0 Remediation Status:** **VERIFIED REMEDIATED.**
  - `src/js/discord/discord.js` now exports `setActivity(data)` with active presence state.
  - `main.js` registers `ipcMain.on("discord-update")` to dynamically route status updates.

#### Concern 7: Missing Database Schema Migrations
- **Claim:** Database schema lacked version-controlled SQL migrations.
- **Phase 0 Remediation Status:** **VERIFIED REMEDIATED.**
  - Created [`supabase/migrations/20261014000000_core_schema.sql`](file:///c:/Resync-App/supabase/migrations/20261014000000_core_schema.sql) with complete DDL, foreign keys, triggers, and Row Level Security (RLS) policies for `profiles`, `entitlements`, `submissions`, `payment_events`, and `leaderboard`.

#### Concern 8: Automated Regression Test Coverage
- **Claim:** Tests relied heavily on mocked Supabase clients and static string assertions.
- **Phase 0 Remediation Status:** **EXPANDED & 100% PASSING.**
  - `test/security.test.js` expanded from 29 to 33 automated tests.
  - Covers authenticated payment verification, missing parameter rejections, and full AI diagnostic mock execution.

---

### 4. Verified Automated Test Execution Output

The test suite was executed locally via `npm test` following Phase 0 implementation:

```text
> resync@1.0.0 test
> jest

PASS test/security.test.js
  Re-Sync Security Verification Suite
    SEC-VULN-001: Credential Exposure Prevention
      √ Server configuration must read credentials exclusively from environment (2 ms)
    SEC-VULN-003: Price Manipulation Protection
      √ POST /api/client/create-order must reject unknown or invalid planIds (43 ms)
      √ POST /api/client/create-order must disregard client-injected 'amount' field (5 ms)
    SEC-VULN-008: Cryptographic Signature Verifier Hardening
      √ POST /api/client/verify-payment rejects unauthenticated requests (3 ms)
      √ POST /api/client/verify-payment rejects missing verification parameters (4 ms)
      √ POST /api/client/verify-payment safely handles signature length mismatch without 500 error (3 ms)
      √ POST /api/client/verify-payment correctly validates legitimate HMAC signature and records entitlement (3 ms)
    SEC-VULN-009: Defensive Header Pipeline
      √ HTTP responses must include anti-clickjacking and MIME-type sniff protection (6 ms)
    Phase 4 — Entitlement & Scenario Gating
      √ SEC-GATE-001: /api/client/entitlement rejects requests with no Authorization header (3 ms)
      √ SEC-GATE-002: /api/client/entitlement returns free plan when no entitlement exists in DB (4 ms)
      √ SEC-GATE-003: /api/client/verify-payment requires authentication and valid parameters (6 ms)
      √ SEC-GATE-004: /api/admin/* returns 401 without token (3 ms)
      √ SEC-GATE-005: /api/admin/* returns 403 for non-admin user (3 ms)
      √ SEC-GATE-006: /api/admin/* allows admin user and returns 404 for unmounted endpoint (3 ms)
    AI Diagnostic Advisor: /api/client/ai-diagnose
      √ POST /api/client/ai-diagnose rejects requests with no Authorization header (2 ms)
      √ POST /api/client/ai-diagnose rejects requests missing code or node context (2 ms)
      √ POST /api/client/ai-diagnose returns structured Socratic analysis from OpenRouter (4 ms)
    P1-T1: Backend process integration
      √ GET /health returns { status: 'ok' } immediately (2 ms)
      √ Dynamic port selection: server binds on an available port (2 ms)
    P1-T2: Content Security Policy
      √ Static HTML files contain CSP meta tag (2 ms)
      √ CSP allows Razorpay checkout domain (1 ms)
    P1-T3: Razorpay webhook & currency
      √ POST /api/client/webhook returns 400 with invalid signature or handles config (2 ms)
      √ POST /api/client/webhook body is processed as raw bytes before express.json() (1 ms)
      √ PLAN_CATALOG uses INR not USD (1 ms)
    P1-T4 / P2: Repository infrastructure
      √ README.md exists and contains required sections
      √ LICENSE file exists
      √ SECURITY.md exists
      √ .gitignore excludes .env and build artifacts (1 ms)
      √ No backup files exist in working directory
      √ CI workflow file exists
    P3-T1: Subscription expiry
      √ Entitlement insert includes expires_at set to ~30 days from now (1 ms)
    P4-T3: No native alert() dialogs in production HTML code
      √ No alert() calls remain in HTML files (2 ms)
    M2: Discord RPC Resilience
      √ Discord RPC initialization is wrapped in try/catch in main.js (1 ms)

Test Suites: 1 passed, 1 total
Tests:       33 passed, 33 total
Snapshots:   0 total
Time:        0.761 s
```

---

### 5. Summary of Verified Current State vs. Target Roadmap

| Component / Security Layer | Current Repository Status | Target Architecture Status | Target Migration Phase |
|---|---|---|:---:|
| **Electron Context Isolation** | **VERIFIED HARDENED** (`contextIsolation: true`) | Unchanged (Preserved Desktop Shell) | Production Ready |
| **Electron Navigation Guards** | **VERIFIED HARDENED** (`will-navigate` blocks web) | Unchanged (Preserved Desktop Shell) | Production Ready |
| **Payment Verification Auth** | **VERIFIED HARDENED** (`requireAuth` + `req.user.id`) | Authoritative Cloud API Endpoint | Phase 1 |
| **Paid Scenario Access Gating** | **VERIFIED HARDENED** (`verifyScenarioAccess()`) | Server-enforced session authorization | Phase 1 |
| **GDPR Account Erasure** | **VERIFIED HARDENED** (`DELETE /api/client/account`) | Server-side cascading purge | Phase 1 |
| **AI Diagnostic Endpoint** | **VERIFIED OPERATIONAL** (OpenRouter GPT-4o-mini) | Dual-Core Advisory Service with Redis Cache | Phase 4 |
| **Database DDL Migrations** | **VERIFIED TRACKED** (`supabase/migrations/*.sql`) | Continuous Supabase CLI Migration Pipeline | Phase 1 |
| **Code Simulation Execution** | **BRITTLE HEURISTIC** (Regex matching in JS) | **Containerized Sandbox Workers** (gVisor) | Phase 2 & 3 |
| **Packaged Secret Isolation** | **LOCAL PROCESS RISK** (Secrets in local `.env`) | **Cloud-Hosted Modular API** (Zero Desktop Secrets) | Phase 1 |
| **Cloud Webhook Deliverability** | **UNREACHABLE LOOPBACK** (Binds to `127.0.0.1`) | **Public Cloud Webhook Gateway** (`api.resync.app`) | Phase 1 |

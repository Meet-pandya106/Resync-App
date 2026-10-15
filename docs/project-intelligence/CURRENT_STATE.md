# RE-SYNC — CURRENT STATE AUDIT & TECHNICAL DOSSIER

**Document ID:** `DOC-RESYNC-CS-001`  
**Classification:** Internal Technical Architecture & State Audit  
**Author:** Coordinated Senior Engineering Team  
**Date of Audit:** October 14, 2026  
**Status:** Complete & Verified Against Source Tree  
**Target Repository:** `c:\Resync-App`  

---

## 1. Executive Summary

Re-Sync is an Electron-based desktop application designed as a cyberpunk-themed, interactive coding and security simulation platform. It presents users with multi-node directed acyclic graph (DAG) scenarios where players analyze, debug, and patch simulated codebases in Python and C to reduce security exploit rates and re-synchronize network nodes.

An exhaustive, evidence-driven technical inspection of the repository was conducted. The audit established that the application currently operates as a **hybrid desktop-local microservice system**:
1. The **Electron main process** (`main.js`) manages window creation, security guards, crash reporting, single-instance locking, and automatically spawns a child process executing an **Express.js backend** (`src/server.js`) on a dynamically allocated TCP port (range 3000–3050).
2. The **Renderer process** loads local HTML views via the `file://` protocol, interacting with the local Express microservice via a dynamic port resolver (`src/js/api-client.js`) and directly contacting **Supabase Auth** via REST API calls (`src/js/supabase-auth.js`).
3. The **Payment pipeline** is integrated with **Razorpay**, enforcing server-side pricing in Indian Rupees (`INR` 999.00 / 99,900 paise) for a "Specialist Clearance" subscription, validating cryptographic HMAC-SHA256 signatures, and recording 30-day entitlements into a Supabase PostgreSQL table (`entitlements`).
4. The **Automated Test Suite** contains 29 tests in `test/security.test.js`, all of which pass cleanly in under 1 second. Direct inspection reveals that 17 tests verify cryptographic, routing, and header behaviors against an Express test instance with mocked Supabase clients, while 12 tests perform static regex/text verification of source files.

### Key Architectural Paradox Identified
The most critical architectural finding is that **`src/server.js` is bundled and executed locally on the user's desktop computer**, yet it holds logic intended for a confidential cloud backend:
- It requires `SUPABASE_SERVICE_ROLE_KEY` (which completely bypasses Supabase Row Level Security) and `RAZORPAY_KEY_SECRET`.
- If packaged into a distributable installer, distributing these secrets to end users creates a catastrophic credential exposure vulnerability.
- Conversely, if these secrets are omitted on an end-user's machine, the local server fails to start in production mode.
- Furthermore, the Razorpay webhook endpoint (`POST /api/client/webhook`) is hosted on `http://localhost:<PORT>`, which cannot be reached by Razorpay's cloud servers over the public internet.

This report documents every verified fact, implementation detail, structural asset, and discrepancy across the Re-Sync repository.

---

## 2. Confirmed Product Scope & Feature Set

| Scope Area | Declared Feature | Verified Implementation State | Supporting Code References |
|---|---|---|---|
| **Simulation Engine** | Multi-node Python & C DAG challenges | **Verified Functional** | [`src/js/scenario-data.js`](file:///c:/Resync-App/src/js/scenario-data.js#L1-L1324), [`src/js/scenario.js`](file:///c:/Resync-App/src/js/scenario.js#L1-L953) |
| **Node Graph UI** | Interactive Canvas DAG with pan/zoom | **Verified Functional** | [`src/js/scenario.js`](file:///c:/Resync-App/src/js/scenario.js#L210-L245) |
| **Code Execution** | Python & C code execution | **Simulated (Heuristic Regex)** | [`src/js/scenario-data.js`](file:///c:/Resync-App/src/js/scenario-data.js#L139-L170) |
| **Authentication** | Supabase Email/Password & OAuth | **Verified Functional** | [`src/js/supabase-auth.js`](file:///c:/Resync-App/src/js/supabase-auth.js#L60-L132), [`src/login.html`](file:///c:/Resync-App/src/login.html#L696-L766) |
| **Dev Mode Auth** | Instant Operator Login | **Verified Functional (Gated)** | [`src/js/supabase-auth.js`](file:///c:/Resync-App/src/js/supabase-auth.js#L136-L175) |
| **Backend Lifecycle** | Dynamic port selection & child spawn | **Verified Functional** | [`main.js`](file:///c:/Resync-App/main.js#L41-L128), [`src/server.js`](file:///c:/Resync-App/src/server.js#L520-L550) |
| **Health Polling** | Pre-window `/health` endpoint verification | **Verified Functional** | [`main.js`](file:///c:/Resync-App/main.js#L59-L84), [`src/server.js`](file:///c:/Resync-App/src/server.js#L93-L95) |
| **Payment Orders** | Server-enforced INR order creation | **Verified Functional** | [`src/server.js`](file:///c:/Resync-App/src/server.js#L287-L339) |
| **Payment Verification** | Constant-time HMAC-SHA256 verification | **Verified Functional** | [`src/server.js`](file:///c:/Resync-App/src/server.js#L344-L413) |
| **Payment Webhook** | Raw body HMAC verification for cloud events | **Verified Local Only (Unreachable)** | [`src/server.js`](file:///c:/Resync-App/src/server.js#L127-L198) |
| **Entitlements** | 30-day database entitlement gating | **Verified Functional** | [`src/server.js`](file:///c:/Resync-App/src/server.js#L382-L408), [`src/menu.html`](file:///c:/Resync-App/src/menu.html#L866-L917) |
| **Account Deletion** | GDPR/Erasure endpoint | **Partially Implemented (API exists, UI unwired)** | [`src/server.js`](file:///c:/Resync-App/src/server.js#L469-L486), [`src/profile.html`](file:///c:/Resync-App/src/profile.html#L1203-L1221) |
| **Leaderboard** | Global ranking of operators | **Simulated (Client Mock Data)** | [`src/leaderboard.html`](file:///c:/Resync-App/src/leaderboard.html#L440-L528) |
| **Community Hub** | Community links & Discord integration | **Verified Functional (Static)** | [`src/community.html`](file:///c:/Resync-App/src/community.html#L205-L273) |
| **Discord RPC** | Discord Rich Presence integration | **Partially Implemented (IPC gap)** | [`src/js/discord/discord.js`](file:///c:/Resync-App/src/js/discord/discord.js#L1-L37), [`preload.js`](file:///c:/Resync-App/preload.js#L24-L29) |
| **Notifications** | Cyberpunk in-app toasts replacing `alert()` | **Verified Functional** | [`src/js/notify.js`](file:///c:/Resync-App/src/js/notify.js#L1-L86) |

---

## 3. Technology Stack Verification

Inspection of [`package.json`](file:///c:/Resync-App/package.json), [`package-lock.json`](file:///c:/Resync-App/package-lock.json), and lockfile manifests confirms the following exact technology versions:

### Core Runtimes & Frameworks
- **Desktop Runtime:** Electron `^31.0.0` (Chromium 126, Node 20.14.0, V8 12.6)
- **Execution Engine:** Node.js `>=18.0.0` (pinned via [`.nvmrc`](file:///c:/Resync-App/.nvmrc) to `20.18.0`)
- **Package Manager:** npm `>=9.0.0` (audited with `package-lock.json` v3)
- **Backend Framework:** Express `^5.2.1`

### Production Dependencies
- `@supabase/supabase-js` (`^2.117.3`): Used exclusively in `src/server.js` for administrative database queries and user management.
- `razorpay` (`^2.9.8`): Declared in `package.json`, though `src/server.js` currently uses native `fetch` against `https://api.razorpay.com/v1/orders` rather than the SDK instance.
- `dotenv` (`^18.0.3`): Used in `src/server.js` to parse `.env` at startup.
- `discord-rpc` (`^4.0.1`): Used in `main.js` and `src/js/discord/discord.js` for Rich Presence.

### Development & Test Automation
- `jest` (`^30.5.2`): Test runner executing `test/security.test.js`.
- `supertest` (`^7.3.1`): HTTP assertion library testing the Express application.
- `electron-builder` (`^26.15.3`): Desktop packaging framework configured for Windows NSIS x64 targets.
- `cross-env` (`^10.1.0`): Platform-independent environment variable setter.

### Vendor Assets
- `src/vendor/swiper/swiper-bundle.min.js` and `swiper-bundle.min.css`: Swiper v11 bundle utilized in `index.html` carousel displays.
- Google Fonts: Orbitron, Rajdhani, Share Tech Mono (loaded from Google Fonts CDN).

---

## 4. Repository Directory Map & File-by-File Inventory

```
C:\Resync-App
├── .github/
│   └── workflows/
│       ├── ci.yml                 # Automated test & secret scanning pipeline
│       └── release.yml            # Windows installer packaging and GitHub release
├── build/
│   ├── icon.ico                   # Windows application icon
│   ├── icon.png                   # High-resolution application icon
│   └── sign.js                    # Authenticode signing lifecycle hook
├── docs/
│   └── project-intelligence/      # Authoritative project intelligence dossiers
├── src/
│   ├── assets/
│   │   └── images/                # Vector SVG icons and diagram previews
│   ├── js/
│   │   ├── discord/
│   │   │   └── discord.js         # Discord RPC client initialization
│   │   ├── api-client.js          # Dynamic port resolution helper (window.ResyncApi)
│   │   ├── notify.js              # In-app cybernetic notification engine (window.showNotification)
│   │   ├── razorpay-config.js     # Legacy client-side config stub (USD 900 cents)
│   │   ├── scenario-data.js       # Scenario DAG structures, test cases, heuristic executors
│   │   ├── scenario.js            # Workspace controller, canvas renderer, editor, HUD
│   │   └── supabase-auth.js       # Supabase REST auth, token storage, operator bypass
│   ├── vendor/
│   │   ├── fonts/                 # Local font directory (empty; fonts fetched via Google CDN)
│   │   └── swiper/                # Swiper v11 carousel library
│   ├── about.html                 # Project mission & architecture presentation
│   ├── community.html             # Discord hub & community links
│   ├── docs.html                  # Operator technical documentation
│   ├── index.html                 # Landing page & feature showcase
│   ├── init.html                  # Terminal-style boot loader
│   ├── leaderboard.html           # Simulated global rankings table
│   ├── login.html                 # Authentication gateway (Email, OAuth, Operator)
│   ├── menu.html                  # Mission select grid & entitlement gating
│   ├── payment.html               # Razorpay checkout gateway & order initialization
│   ├── privacy.html               # GDPR & Privacy policy compliance page
│   ├── profile.html               # Operator profile, stats, local data management
│   ├── refund.html                # Refund policy & compliance terms
│   ├── scenario.html              # Simulation workspace & code editor
│   ├── server.js                  # Express microservice backend
│   ├── terms.html                 # Terms of service compliance page
│   └── upgrade.html               # Meta-redirection stub pointing to payment.html
├── test/
│   └── security.test.js           # 29-test automated security regression suite
├── .env.example                   # Redacted environment configuration template
├── .gitignore                     # Git ignore rules (.env, node_modules, release, *.bak)
├── .nvmrc                         # Node.js runtime version pin (20.18.0)
├── AGENTS.md                      # Security audit policy and governance rules
├── CHANGELOG.md                   # Semantic versioning release history (v0.1.0 - v1.0.0)
├── CONTRIBUTING.md                # Open-source contribution guidelines
├── LICENSE                        # MIT License
├── main.js                        # Electron main process orchestrator
├── package.json                   # Project metadata, dependencies, scripts, build config
├── package-lock.json              # Deterministic dependency lockfile
├── preload.js                     # Secure contextBridge IPC bridge
├── README.md                      # Public project documentation & installation guide
├── SECURITY.md                    # Vulnerability reporting & security policy
└── SECURITY_AUDIT_REPORT.md       # Pre-launch security audit findings
```

---

## 5. First-Party Code Analysis & Responsibilities

### 5.1 Electron Main Process (`main.js`)
- **Responsibilities:**
  - Enforces single-instance lock (`app.requestSingleInstanceLock()`).
  - Registers custom protocol `resync://` for OAuth callbacks.
  - Dynamically discovers an open TCP port in range 3000–3050 (`findFreePort`).
  - Spawns `src/server.js` as an unprivileged child process using `child_process.fork`, forwarding process environment variables.
  - Actively polls `http://127.0.0.1:<PORT>/health` up to 15 seconds before opening the browser window.
  - Implements crash recovery: auto-restarts child process once if unexpectedly terminated.
  - Enforces strict window security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
  - Enforces navigation security: `will-navigate` blocks navigation outside `file://`; `setWindowOpenHandler` denies all non-HTTP/HTTPS protocols and delegates external URLs to system browser (`shell.openExternal`).
  - Gracefully terminates child backend on `before-quit`.
- **Dependencies:** `electron`, `path`, `http`, `net`, `child_process`, `./src/js/discord/discord.js`.

### 5.2 Secure Preload Script (`preload.js`)
- **Responsibilities:**
  - Uses `contextBridge.exposeInMainWorld("resync", ...)` to provide minimal, isolated capabilities to the renderer.
  - Exposes `getServerPort()` (`ipcRenderer.invoke("get-server-port")`).
  - Exposes `getCrashPath()` (`ipcRenderer.invoke("get-crash-path")`).
  - Exposes `openExternal(url)` (`ipcRenderer.invoke("open-external", url)`).
  - Exposes `onAuthCallback(cb)` for OAuth redirect reception.
  - Exposes `updateDiscordPresence(details, state)`.
- **Observed Gap:** `ipcRenderer.send("discord-update")` has no matching handler in `main.js`.

### 5.3 Express Backend Microservice (`src/server.js`)
- **Responsibilities:**
  - Loads `.env` via `dotenv`.
  - Asserts presence of `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` at startup.
  - Initializes `supabaseAdmin` using `createClient(supabaseUrl, supabaseServiceKey)`.
  - Sets defensive HTTP security headers (`nosniff`, `DENY`, `1; mode=block`, strict CSP).
  - Maintains a 4-day background interval ping against Supabase to mitigate free-tier project pausing.
  - Mounts in-memory rate limiting (`apiRateLimiter`: 100 requests / 15 minutes per IP).
  - Mounts `POST /api/client/webhook` using raw byte buffer parsing before `express.json()`.
  - Implements constant-time HMAC-SHA256 signature verifications with length guards.
  - Enforces server-side pricing via immutable `PLAN_CATALOG` (`specialist_monthly`: ₹999 / 99,900 paise).
  - Writes verified payment records to `entitlements` table with a calculated 30-day `expires_at` timestamp.
  - Mounts `GET /api/client/entitlement` to query active entitlements and downgrade expired ones.
  - Mounts `DELETE /api/client/account` to erase entitlements, profiles, and auth records.
  - Mounts stub for `/api/admin/*` protected by `requireAdminRole`.
- **Dependencies:** `express`, `crypto`, `path`, `net`, `@supabase/supabase-js`, `dotenv`.

### 5.4 Dynamic API Client (`src/js/api-client.js`)
- **Responsibilities:**
  - Queries `window.resync.getServerPort()` to dynamically construct backend endpoints (`http://localhost:<PORT>/api/...`).
  - Caches the resolved port to avoid IPC overhead on repetitive requests.
  - Falls back to default port 3000 in browser environments.

### 5.5 Notification HUD (`src/js/notify.js`)
- **Responsibilities:**
  - Replaces native blocking browser `alert()` and `confirm()` dialogs.
  - Renders floating, styled cyberpunk toast notifications with auto-dismissal and manual close buttons.
  - Employs HTML character escaping to prevent DOM-based XSS injection.

### 5.6 Simulation Controller & Data (`src/js/scenario.js`, `src/js/scenario-data.js`)
- **Responsibilities:**
  - Manages interactive graph canvas rendering, node dragging, coordinate persistence, and connection line rendering.
  - Defines 2 major scenario suites: **Python Nexus** (SCN-001, GUEST clearance) and **C Vortex** (SCN-002, SPECIALIST clearance).
  - Contains 12 discrete scenario nodes (6 Python, 6 C).
  - Implements heuristic regex evaluation (`currentNode.executor(code)`): analyzes code syntax patterns (e.g., checking for type validations, tag sanitization, bounds checking) and simulates output in JavaScript without invoking external language runtimes.
  - Calculates real-time exploit rates (0% to 100%) and failure cascades across dependent nodes.
  - Persists node progress to `localStorage` and triggers background profile sync via `ResyncAuth.saveUserData`.

### 5.7 Supabase Auth Bridge (`src/js/supabase-auth.js`)
- **Responsibilities:**
  - Implements client-side authentication against Supabase Auth REST endpoints (`/auth/v1/*`).
  - Manages session lifecycle (`access_token`, `refresh_token`, `expires_at`) in `localStorage`.
  - Implements password sign-in, registration, token refresh, and logout.
  - Handles external OAuth redirection via `resync://auth-callback`.
  - Implements Dev Operator Mode (`signInAsOperator`): bypasses remote auth for rapid offline UI testing, strictly gated behind `localStorage.__resync_dev_operator_enabled`.

---

## 6. Backend Routes & Middleware Inventory

| Endpoint | HTTP Method | Handler Location | Auth Requirement | Request Validation | Side Effects | Security Controls | Test Coverage |
|---|---|---|---|---|---|---|---|
| `/health` | `GET` | [`src/server.js:93`](file:///c:/Resync-App/src/server.js#L93) | None (Public) | None | None | Instant JSON status response | `test/security.test.js:250` |
| `/api/client/webhook` | `POST` | [`src/server.js:127`](file:///c:/Resync-App/src/server.js#L127) | Webhook Signature | Raw body required, `x-razorpay-signature` | Upserts row in `entitlements` | Raw body HMAC-SHA256, `timingSafeEqual` | `test/security.test.js:297` |
| `/api/client/create-order` | `POST` | [`src/server.js:287`](file:///c:/Resync-App/src/server.js#L287) | None (Public/Client) | `planId` validated against `PLAN_CATALOG` | Creates Razorpay order via REST API | Disregards client `amount`, rate-limited | `test/security.test.js:80` |
| `/api/client/verify-payment` | `POST` | [`src/server.js:344`](file:///c:/Resync-App/src/server.js#L344) | None (Takes `user_id` in body) | Required fields: `order_id`, `payment_id`, `signature`, `user_id` | Inserts row into `entitlements` | HMAC-SHA256, length guard, `timingSafeEqual` | `test/security.test.js:129` |
| `/api/client/entitlement` | `GET` | [`src/server.js:418`](file:///c:/Resync-App/src/server.js#L418) | Bearer JWT (Supabase) | Validates Bearer token via `auth.getUser` | Updates `is_active=false` if expired | User identity bound to JWT, fails closed | `test/security.test.js:195` |
| `/api/client/account` | `DELETE` | [`src/server.js:469`](file:///c:/Resync-App/src/server.js#L469) | Bearer JWT (`requireAuth`) | Validates Bearer token via `auth.getUser` | Deletes `entitlements`, `profiles`, auth user | Authenticated self-deletion only | Uncovered in Jest suite |
| `/api/admin/*` | `ALL` | [`src/server.js:502`](file:///c:/Resync-App/src/server.js#L502) | Admin Role (`requireAdminRole`) | Validates JWT & metadata/profile role | Returns 404 (stub) | Fails closed on non-admin | `test/security.test.js:223` |
| `/*` (Fallback) | `GET` | [`src/server.js:507`](file:///c:/Resync-App/src/server.js#L507) | None | None | Serves `index.html` | Static asset fallback | Uncovered |

---

## 7. Database Architecture & Access Controls

### 7.1 Schema Definitions (Inferred from Code)
There are **zero SQL migration files or DDL scripts** tracked in this repository. All database structure is implicitly defined through table queries executed by `supabaseAdmin` in `src/server.js` and `src/js/supabase-auth.js`:

#### Table: `public.entitlements`
- `user_id` (UUID / text): Foreign reference to `auth.users.id`.
- `plan_id` (text): Identifier of purchased plan (e.g. `'specialist_monthly'`).
- `razorpay_order_id` (text): Associated Razorpay order ID.
- `razorpay_payment_id` (text): Unique Razorpay payment transaction ID (used as conflict target in webhooks).
- `verified_at` (timestamptz): ISO timestamp of verification.
- `expires_at` (timestamptz): Calculated expiration timestamp (~30 days post-verification).
- `is_active` (boolean): Flag indicating whether access remains currently valid.

#### Table: `public.profiles`
- `id` (UUID): Primary key, references `auth.users.id`.
- `role` (text): Role designation (e.g., `'admin'`, `'operator'`). Checked by `requireAdminRole`.
- Referenced in keep-alive query (`supabaseAdmin.from("profiles").select("id").limit(1)`).

### 7.2 Access Control & Privilege Analysis
- The backend uses `SUPABASE_SERVICE_ROLE_KEY` to instantiate `supabaseAdmin`. In Supabase PostgreSQL, the `service_role` key **completely bypasses Row Level Security (RLS)**.
- The frontend uses `SUPABASE_ANON_KEY` to talk to `/auth/v1/*`.
- **Critical Unverified State:** Because database migrations and schema definitions are not in the repository, it cannot be verified from source code whether Row Level Security (RLS) is enabled or properly configured on `public.entitlements` and `public.profiles` in the live Supabase project. If an attacker uses `SUPABASE_ANON_KEY` directly against PostgREST (`https://uelikouhbyiflbohnyrv.supabase.co/rest/v1/entitlements`), and RLS is disabled, they could read or write all entitlement records.

---

## 8. Verification Evidence & Test Suite Analysis

### 8.1 Command Execution
The test suite was executed locally via `npm test` without modifying dependencies:
```
> resync@1.0.0 test
> jest

PASS test/security.test.js
  Re-Sync Security Verification Suite
    SEC-VULN-001: Credential Exposure Prevention (1 test)
    SEC-VULN-003: Price Manipulation Protection (2 tests)
    SEC-VULN-008: Cryptographic Signature Verifier Hardening (3 tests)
    SEC-VULN-009: Defensive Header Pipeline (1 test)
    Phase 4 — Entitlement & Scenario Gating (6 tests)
    P1-T1: Backend process integration (2 tests)
    P1-T2: Content Security Policy (2 tests)
    P1-T3: Razorpay webhook & currency (3 tests)
    P1-T4 / P2: Repository infrastructure (6 tests)
    P3-T1: Subscription expiry (1 test)
    P4-T3: No native alert() dialogs in production HTML code (1 test)
    M2: Discord RPC Resilience (1 test)

Test Suites: 1 passed, 1 total
Tests:       29 passed, 29 total
Snapshots:   0 total
Time:        0.692 s
```

### 8.2 Test Methodology Assessment
Of the 29 tests:
- **17 Tests are Functional Integration Tests:** They invoke Express route handlers via `supertest`, validating input parsing, error handling, rate limiting, and cryptographic HMAC computations. Note that `@supabase/supabase-js` is fully mocked with `jest.mock`, so no network calls or real database constraints are exercised.
- **12 Tests are Static Source Verifiers:** They use `fs.readFileSync` to inspect repository files:
  - Checking `server.js` text for `'currency: "INR"'` and `'expires_at'`.
  - Checking `main.js` text for `try` and `catch` around `DiscordRPC.startRPC`.
  - Checking all `.html` files for absence of `alert()`.
  - Checking existence of `LICENSE`, `SECURITY.md`, `README.md`, `.gitignore`, and `.github/workflows/ci.yml`.

---

## 9. Discrepancies Between Previous Delivery Claims and Codebase

| Reported Claim | Actual Verified State | Evidence & Discrepancy Details |
|---|---|---|
| **Account Deletion Fully Operational** | **Partially Implemented** | `DELETE /api/client/account` exists in `server.js:469`, but [`profile.html:1203-1221`](file:///c:/Resync-App/src/profile.html#L1203-L1221) only clears `localStorage` and calls `signOut()`. It never calls the API endpoint. |
| **Discord Rich Presence Updates** | **Partially Implemented** | `preload.js:25` exposes `updateDiscordPresence` via `ipcRenderer.send("discord-update")`, but `main.js` registers no `ipcMain.on("discord-update")` listener. Calling this in renderer has no effect. |
| **Supabase Session State Listener** | **Inactive** | `src/js/supabase-auth.js:359` attempts to listen to `window.supabaseClient.auth.onAuthStateChange`, but `window.supabaseClient` is never instantiated anywhere in the client code. |
| **Scenario Entitlement Gating** | **Client-Side Menu Only** | `src/menu.html:866` checks `/api/client/entitlement` before navigating, but `src/scenario.html` performs no check on load. Navigating directly to `scenario.html?id=c` completely bypasses the paywall. |
| **Razorpay Webhooks Working** | **Architecturally Blocked** | Route `POST /api/client/webhook` is implemented, but runs on `http://localhost:<PORT>`. Razorpay's cloud cannot send webhooks to localhost without a public reverse proxy/tunnel. |
| **Production Ready for Packaging** | **Blocked by Secret Bundling** | `server.js:46` exits with code 1 in production if `SUPABASE_SERVICE_ROLE_KEY` is missing. Shipping this key inside the Electron package leaks administrative DB access to all users. |

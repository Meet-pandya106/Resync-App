# Re-Sync Security Architecture & Trust Boundaries

## 1. Trust Boundaries & Threat Model

Re-Sync establishes several distinct security trust boundaries to protect user data, administrative operations, billing integrity, and host operating system stability:

```mermaid
flowchart TD
    subgraph UntrustedZone["Boundary 0: Untrusted / Renderer Context"]
        WebRenderer["Electron Renderer (DOM / HTML / Web JS)"]
        UserCode["Student Submitted Code"]
    end

    subgraph DesktopIPCZone["Boundary 1: Desktop IPC Boundary"]
        ContextBridge["preload.js Context Bridge\n(contextIsolation: true, sandbox: true)"]
    end

    subgraph LocalDaemonZone["Boundary 2: Application Daemon Boundary"]
        ExpressServer["Node.js / Express Daemon (src/server.js)\nRate Limiters, JWT Validation, Route Handlers"]
        AdminGuards["Admin Framework (src/admin/guard.js)\nRole Check, AAL2 MFA Check, Reauth Check"]
    end

    subgraph SandboxZone["Boundary 3: Execution Sandbox Boundary"]
        ChildProcess["Local Child Process Runner\n(os.tmpdir()/resync-sandbox/)"]
    end

    subgraph CloudZone["Boundary 4: Upstream Cloud Boundary"]
        SupabaseCloud["Supabase Auth & PostgreSQL (RLS)"]
        RazorpayCloud["Razorpay API & Webhooks"]
    end

    WebRenderer -->|Allowed IPC APIs| ContextBridge
    ContextBridge -->|Native IPC| ExpressServer
    WebRenderer -->|HTTP Bearer Tokens| ExpressServer
    ExpressServer --> AdminGuards
    ExpressServer -->|Ephemeral Execution| ChildProcess
    UserCode -.->|Confined to Workspace| ChildProcess
    ExpressServer -->|TLS 1.3 / Secret Key| SupabaseCloud
    ExpressServer -->|TLS 1.3 / Basic Auth| RazorpayCloud
```

---

## 2. Authentication vs. Authorization

### 2.1 Authentication (Identity Verification)
- **Identity Provider:** Supabase GoTrue acts as the authoritative identity provider (IdP), issuing signed asymmetric JSON Web Tokens (JWTs).
- **Session Tokens:** Tokens contain claims including `sub` (User UUID), `email`, `aal` (Authenticator Assurance Level), and `exp` (Expiration).
- **Application Validation:** In `src/server.js`, `requireAuth` extracts the Bearer token, validates expiration, and extracts claims via Supabase client utilities or public key parsing.
- **Fail-Closed Design:** Requests lacking an `Authorization: Bearer <token>` header immediately fail with HTTP 401 Unauthorized (`SEC-GATE-001`).

### 2.2 Authorization & Role-Based Access Control (RBAC)
- **Standard User:** Permitted to query public scenarios, submit code for evaluation, manage their personal profile, and inspect their own payment orders.
- **Specialist Operator:** Activated upon payment verification; unlocks Intermediate, Advanced, and Expert scenarios.
- **Administrator:** Authorized to view system telemetry, operational error logs, user listings, and system metrics.

---

## 3. Administrative Protection & Dual-Layer MFA Guards

Administrative endpoints under `/api/admin/*` are protected by a dual-guard architecture defined in `src/admin/guard.js` and mounted in `src/admin/routes.js`:

### 3.1 Standard Guard (`standardGuard`)
- Mounted globally on `router.use(standardGuard)` in `src/admin/routes.js:41`.
- **Role Verification:** Confirms that the caller has `role === 'admin'` in `user_roles` or `profiles`.
- **AAL2 Requirement:** Evaluates JWT claims for Authenticator Assurance Level 2:
  ```javascript
  // src/admin/guard.js:164-171
  const claims = extractJwtClaims(token);
  const tokenAal = claims.aal === "aal2" || user.aal === "aal2" ? "aal2" : "aal1";
  if (tokenAal !== "aal2") {
    return res.status(403).json({
      error: "MFA_REQUIRED",
      message: "MFA required: elevated assurance level AAL2 required for admin access",
      currentLevel: tokenAal,
      requiredLevel: "aal2",
    });
  }
  ```
- **Consequence:** An attacker who possesses an admin account password cannot access administrative metrics or telemetry without successfully passing a TOTP second-factor challenge.

### 3.2 Sensitive Mutation Guard (`sensitiveMutationGuard`)
- Mounted on state-changing administrative actions (`src/admin/routes.js:38`).
- **Recent Re-Authentication:** Verifies that the TOTP authentication event in `claims.amr` occurred within the last 600 seconds (`maxMfaAgeSeconds: 600`). If older than 10 minutes, rejects with `REAUTH_REQUIRED`.

---

## 4. Electron Desktop Process Isolation

| Control | Implementation Location | Verified Configuration | Security Objective |
| :--- | :--- | :--- | :--- |
| **Context Isolation** | `main.js:224` | `contextIsolation: true` | Prevents renderer scripts from accessing Electron internal APIs |
| **Sandbox Enablement** | `main.js:226` | `sandbox: true` | Restricts renderer processes within OS-level Chromium sandboxes |
| **Node Integration** | `main.js:225` | `nodeIntegration: false` | Disables Node.js primitives (`require`, `process`) in web views |
| **Navigation Guard** | `main.js:233-238` | `webContents.on('will-navigate')` | Intercepts external URLs and redirects to system browser |
| **Popup Window Guard**| `main.js:241-260` | `webContents.setWindowOpenHandler` | Blocks rogue windows; forces `sandbox: true` on auth popups |
| **ASAR Cleanliness** | `scripts/verify-release-artifact.js` | 10 Automated Checks | Proves server code, `.env`, and tests are excluded from `app.asar` |

---

## 5. Payment Security & State Machine Discipline

- **Catalog Price Enforcement:** The server enforces authoritative plan amounts from `PLAN_CATALOG` (`specialist_monthly`: ₹999). Any client-supplied price or amount parameter is discarded (`PENTAGI-MEM-002`).
- **Timing-Safe Signature Validation:** Razorpay signatures are verified using `crypto.timingSafeEqual()` on raw SHA-256 HMAC buffers, preventing timing side-channel attacks (`PENTAGI-MEM-001`).
- **Monotonic State Machine:** Order records follow a monotonic progression: `created` -> `paid` or `created` -> `failed`. A `paid` order cannot be transitioned backwards.
- **Idempotent Reconciliation:** Webhook events are deduplicated against a unique `event_id` ledger in `payment_events`.

---

## 6. CodeSpace Sandbox Execution & Resource Bounds

User-submitted code is executed locally via `src/runner/local-sandbox.js`:

### 6.1 Implemented Defenses
1. **Ephemeral Directories:** Code is written to a uniquely generated path:
   `os.tmpdir()/resync-sandbox/run-<timestamp>-<randomBytes>/`
   Cleaned up synchronously via `fs.rmSync(workspaceDir, { recursive: true, force: true })`.
2. **Environment Variable Scrubbing:** `getStrippedEnvironment()` whitelists only benign operating system variables (`PATH`, `TEMP`, `SYSTEMROOT`) and explicitly scrubs all parent cloud credentials (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`).
3. **Path Traversal Sanitization:** `unpackWorkspaceFiles()` rejects files containing `..`, absolute paths, drive letters (`C:`), or null bytes (`\0`). Collisions with reserved test runners (`harness.py`, `Runner.java`, `main.exe`) are blocked.
4. **Execution Timeouts:** A hard timeout of 5,000ms (`DEFAULT_TIMEOUT_MS`) terminates runaway child processes using `killProcessTree()` (`taskkill /F /T` on Windows).
5. **Output Buffer Caps:** Captured `stdout` and `stderr` buffers are capped at 64KB (`MAX_OUTPUT_BYTES`) to prevent memory exhaustion.

### 6.2 Architectural Boundary Disclosure
> [!WARNING]
> **LOCAL CHILD-PROCESS EXECUTION LIMITATION:**  
> The current execution runner operates as an unprivileged child process of the local OS user account. It does **NOT** provide Linux kernel namespaces, cgroups, or virtualization-based container isolation (such as Docker, gVisor, or nsjail). A malicious user on a shared server could theoretically inspect other local user files or execute syscalls within their OS user privileges. For commercial multi-tenant deployment, containerized remote workers are mandatory.

---

## 7. Architect AI Anti-Leak & Solution Protection

Re-Sync integrates an AI diagnostic advisor (`src/services/ai-advisor.js`) that provides Socratic debugging guidance without revealing challenge solutions:

```mermaid
flowchart TD
    UserQuery["User Asks: 'Give me the solution code'"]
    PolicyGuard["src/services/architect-policy.js\nRegex & AST Socratic Filter"]
    LocalFallback["Generate Socratic Hint Locally\n(Level 1-4 Socratic Guidance)"]
    OpenRouter["OpenRouter API\n(Upstream LLM Provider)"]
    ResponseSanitizer["Post-Provider Leakage Scanner"]
    FinalReply["Socratic Hint Delivered to User"]

    UserQuery --> PolicyGuard
    PolicyGuard -->|Solution Demand Detected| LocalFallback
    PolicyGuard -->|Compliant Conceptual Query| OpenRouter
    OpenRouter --> ResponseSanitizer
    ResponseSanitizer -->|Compliant| FinalReply
    ResponseSanitizer -->|Leak Detected| LocalFallback
    LocalFallback --> FinalReply
```

---

## 8. Open Baseline Security Findings (SEC-001 through SEC-005)

The following findings were confirmed on baseline commit `a02c1f9a` and remain open in the application source code:

| ID | Title | Severity | CVSS v3.1 | Code Location | Exploitability Precondition | Proposed Remediation |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| **SEC-001** | Admin Role Claim via Metadata Fallback | **Medium** | **4.8** | `src/server.js:2768`<br>`src/admin/guard.js:124` | Requires auth flow yielding null email (anonymous/phone auth). Blocked from mutations by AAL2 TOTP. | Strictly enforce verified top-level email; remove metadata check. |
| **SEC-002** | Null-Owner Payment Order IDOR Window | **Low** | **3.1** | `src/server.js:1155` | Requires null-owner order in DB and knowledge of random 14-char order ID. Migrations declare `NOT NULL`. | Positive ownership check: `order.user_id && order.user_id === userId`. |
| **SEC-003** | Outdated Transitive Dependencies | **Medium** | Multiple | `package-lock.json` | Non-reachable at runtime (`extract-zip`), low exposure (`follow-redirects`), non-configured fuses (`electron`). | Upgrade Electron to v45.x; run `npm audit fix`. |
| **SEC-004** | Missing Request Body Defaulting | **Low** | N/A | `src/server.js:2216` | Send non-JSON body to `/evaluate`. Caught by route try/catch (HTTP 500); server does not crash. | Safely default body: `req.body \|\| {}`. |
| **SEC-005** | Framework Header Banner Disclosure | **Info** | N/A | `src/server.js:6-12` | Passive inspection of HTTP response headers. | `app.disable("x-powered-by")`. |

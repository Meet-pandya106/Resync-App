# Re-Sync System Architecture Specification

## 1. Architectural Overview & Design Philosophy

Re-Sync is designed as a hybrid desktop-and-microservice software engineering simulation environment. Unlike purely cloud-hosted competitive programming platforms, Re-Sync operates primarily as a **local desktop application** containing an integrated Node.js/Express backend daemon that executes on the developer's workstation. Cloud services (Supabase and Razorpay) are utilized exclusively for persistent user identity, access entitlements, and payment processing.

The core design objectives are:
1. **Low-Latency Simulation:** Code execution, evaluation, and grading occur on the local host machine, eliminating cloud queue delays.
2. **Defensive Separation of Concerns:** Strict process boundaries isolate the desktop renderer (HTML/CSS/JS) from native operating system access via Electron's context bridge.
3. **Fail-Closed Security Architecture:** Authentication and administrative authorization enforce cryptographic JWT claim verification, Authenticator Assurance Level 2 (AAL2) multi-factor checks, and timing-safe webhook processing.

---

## 2. System Context Diagram

The following Mermaid diagram illustrates Re-Sync's boundaries and interactions with external cloud systems:

```mermaid
flowchart TD
    subgraph ClientHost["User Workstation / Local Machine"]
        User(["Student / Software Engineer"])
        
        subgraph ReSyncDesktop["Re-Sync Desktop Environment"]
            Electron["Electron Shell (main.js)\nWindow Management & IPC"]
            UI["Renderer UI (index.html, scenario.html)\nVanilla JS, Monaco Editor, Tailwind CSS"]
            Preload["Context Bridge (preload.js)\nsandbox: true, contextIsolation: true"]
            Daemon["Local Express Daemon (src/server.js)\nPort 3000 / Dynamic Fallback"]
            Sandbox["Ephemeral Sandbox Runner (src/runner/)\nProcess Tree Isolation, Env Scrubbing"]
        end
    end

    subgraph ExternalCloud["External Upstream Infrastructure"]
        SupabaseAuth["Supabase GoTrue Auth\nJWT Issuance, Refresh & MFA"]
        SupabaseDB["Supabase PostgreSQL 15\nProfiles, Entitlements, Orders, RLS"]
        RazorpayGW["Razorpay Payment Gateway\nOrder Creation & Webhooks"]
        OpenRouterAI["OpenRouter / LLM Gateway\nSocratic Mentorship Assistance"]
    end

    User -->|Interacts with UI| UI
    UI -->|Audited IPC API| Preload
    Preload -->|IPC Messages| Electron
    UI -->|HTTP Bearer Requests| Daemon
    Daemon -->|Executes Code| Sandbox
    Daemon -->|Verify JWT & Query RLS| SupabaseDB
    UI -->|User Login / Signup| SupabaseAuth
    Daemon -->|Orders & Webhook Verification| RazorpayGW
    Daemon -->|Socratic AI Queries| OpenRouterAI
```

---

## 3. Architectural Layers

### 3.1 Desktop Shell Layer (Electron)
- **Main Process (`main.js`):** Manages the native operating system window lifecycle, single-instance locks (`app.requestSingleInstanceLock()`), crash reporting (`crashReporter`), and protocol deep-linking (`resync://`). It initiates dynamic port scanning (`findFreePort()`) and launches the local backend daemon.
- **Preload Context Bridge (`preload.js`):** Exposes a strictly audited API surface to the renderer process via `contextBridge.exposeInMainWorld("api", { ... })`. Renderer code has zero direct access to Node.js built-ins (`fs`, `child_process`, `net`).
- **Renderer UI (`src/*.html`, `src/js/*.js`):** Client interface built with semantic HTML5, modern CSS, and modular vanilla JavaScript. It handles CodeSpace interactions, scenario transitions, and client-side state management.

### 3.2 Local Microservice Daemon Layer (Express)
- **Primary Server (`src/server.js`):** An embedded Express server running on `127.0.0.1:3000` (or dynamic port 3001–3050). It hosts endpoints for code evaluation, billing order management, profile synchronization, and administrative operations.
- **Administrative Subsystem (`src/admin/`):** Houses route controllers (`routes.js`), dual-layer MFA guards (`guard.js`), in-memory ring-buffer telemetry (`telemetry.js`), and input validation schemas (`validators.js`).

### 3.3 Execution & Evaluation Layer
- **Local Sandbox Runner (`src/runner/local-sandbox.js`):** Manages ephemeral directory scaffolding in `os.tmpdir()/resync-sandbox/run-<id>`, scrubs parent environment variables (`getStrippedEnvironment()`), checks path traversal payloads, and terminates runaway child processes using `killProcessTree()`.
- **Evaluation Engine (`src/evaluator/evaluation-engine.js`):** Implements the calibrated 100-point rubric, comparing student output against expected outputs using normalized `semanticDeepEqual()`.

### 3.4 Upstream Persistence & Integration Layer
- **Supabase GoTrue & PostgreSQL:** Authenticates users via stateless JWTs. Migrations declare tables (`profiles`, `user_roles`, `payment_orders`, `entitlements`, `audit_logs`) protected by PostgreSQL Row Level Security (RLS).
- **Razorpay Payments:** Manages subscriptions for the Specialist Monthly plan (₹999). Validates signatures via timing-safe HMAC-SHA256 (`crypto.timingSafeEqual`).
- **Architect AI Advisor (`src/services/ai-advisor.js`):** Connects to OpenRouter for Socratic code assistance, protected by pre-provider regex filters preventing solution disclosure.

---

## 4. Component Architecture Diagram

```mermaid
flowchart LR
    subgraph UI_Layer["Renderer Layer"]
        Monaco["Code Editor UI"]
        StateMgr["Client State Manager"]
        APIClient["src/js/api-client.js"]
    end

    subgraph IPC_Bridge["IPC Context Bridge"]
        PreloadBridge["preload.js\ncontextBridge"]
    end

    subgraph Daemon_Layer["Local Daemon (src/server.js)"]
        AuthMiddleware["requireAuth\nJWT Verification"]
        AdminGuard["src/admin/guard.js\nAAL2 & Reauth Step-Up"]
        Router["Express API Router"]
        EvalEngine["src/evaluator/\nEvaluation Engine"]
        RunnerAdapter["src/runner/\nSandbox Adapters"]
    end

    subgraph DB_Cloud["Supabase Backend"]
        GoTrue["Auth Service"]
        Postgres["PostgreSQL Database"]
    end

    Monaco --> APIClient
    StateMgr --> APIClient
    APIClient --> PreloadBridge
    PreloadBridge --> Router
    Router --> AuthMiddleware
    AuthMiddleware --> AdminGuard
    Router --> EvalEngine
    EvalEngine --> RunnerAdapter
    AuthMiddleware -.->|Validate Claims| GoTrue
    Router -.->|Persist / Query| Postgres
```

---

## 5. Sequence Diagrams

### 5.1 Authentication & Administrative Privilege Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Admin
    participant UI as Desktop Renderer
    participant GoTrue as Supabase Auth (GoTrue)
    participant Server as Express Server (src/server.js)
    participant Guard as Admin Guard (src/admin/guard.js)
    participant DB as Supabase PostgreSQL

    User->>UI: Enters Credentials & Logs In
    UI->>GoTrue: supabase.auth.signInWithPassword()
    GoTrue-->>UI: Returns Session (JWT with aal1 claim)
    
    opt Administrative Role Claim
        UI->>Server: POST /api/client/claim-admin (Bearer JWT)
        Server->>Server: Checks email against RESYNC_ADMIN_EMAILS
        Server->>DB: Upsert user_roles (role = 'admin')
        Server-->>UI: HTTP 200 { ok: true, role: 'admin' }
    end

    opt Access Admin Telemetry
        UI->>Server: GET /api/admin/metrics (Bearer JWT)
        Server->>Guard: standardGuard()
        Guard->>Guard: Checks role === 'admin'
        Guard->>Guard: Checks token.aal === 'aal2'
        alt User has only AAL1
            Guard-->>UI: HTTP 403 { error: 'MFA_REQUIRED', requiredLevel: 'aal2' }
        else User has AAL2 TOTP
            Guard->>DB: Record Admin Audit Event
            Guard-->>Server: next()
            Server-->>UI: HTTP 200 { telemetrySummary }
        end
    end
```

### 5.2 CodeSpace Submission Evaluation Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Student as Student
    participant UI as CodeSpace UI
    participant Server as Express Server (src/server.js)
    participant Engine as Evaluator (src/evaluator/)
    participant Sandbox as Runner (src/runner/local-sandbox.js)
    participant Process as OS Child Process

    Student->>UI: Clicks "Run Tests / Evaluate"
    UI->>Server: POST /api/client/submissions/evaluate { challengeId, code, language }
    Server->>Server: Validates Rate Limit & Auth
    Server->>Engine: evaluateSubmission(challengeId, sourceCode, languageId)
    Engine->>Sandbox: createWorkspace()
    Sandbox-->>Engine: Returns { runId, workspaceDir }
    Engine->>Sandbox: unpackWorkspaceFiles(workspaceDir, files)
    Sandbox->>Sandbox: Path Traversal & File Size Check (max 64KB)
    Engine->>Sandbox: executeLanguageAdapter(workspaceDir)
    Sandbox->>Sandbox: getStrippedEnvironment() (Scrub secrets)
    Sandbox->>Process: child_process.spawn(executable, args, { env: safeEnv, timeout: 5000 })
    Process-->>Sandbox: Returns stdout, stderr, exitCode
    Sandbox->>Sandbox: killProcessTree(pid)
    Sandbox-->>Engine: Returns RunnerResult
    Engine->>Engine: Computes 100-Point Calibrated Rubric (60/15/10/10/5)
    Engine->>Sandbox: cleanup() (rmdir workspace)
    Engine-->>Server: Returns EvaluationResult
    Server-->>UI: HTTP 200 { success: true, score: 95, breakdown, status: 'PASSED' }
    UI-->>Student: Renders Feedback & Test Case Results
```

### 5.3 Payment Order Reconciliation & Entitlement Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Customer as User
    participant UI as Desktop UI
    participant Server as Express Server
    participant Gateway as Razorpay API
    participant DB as Supabase PostgreSQL

    Customer->>UI: Selects "Upgrade to Specialist" (₹999)
    UI->>Server: POST /api/client/create-order { planId: 'specialist_monthly' }
    Server->>Server: Looks up authoritative price in PLAN_CATALOG (99900 paise)
    Server->>Gateway: POST /v1/orders { amount: 99900, currency: 'INR' }
    Gateway-->>Server: Returns order_id (e.g. order_P1a2B3c4D5e6F7)
    Server->>DB: INSERT payment_orders (order_id, user_id, status='created')
    Server-->>UI: HTTP 200 { order_id, amount, currency, key }
    UI->>Customer: Opens Razorpay Checkout Modal
    Customer->>Gateway: Completes Payment
    Gateway-->>UI: Returns { razorpay_payment_id, razorpay_signature }
    UI->>Server: POST /api/client/verify-payment { order_id, payment_id, signature }
    Server->>Server: crypto.timingSafeEqual(expectedHmac, receivedHmac)
    Server->>DB: INSERT INTO entitlements (user_id, plan_id, is_active=true, expires_at=+30d)
    Server->>DB: UPDATE payment_orders SET status='paid'
    Server-->>UI: HTTP 200 { success: true, entitlement: { is_active: true } }
    UI-->>Customer: Unlocks Specialist Scenarios
```

---

## 6. External Integrations & Trust Boundaries

| Integration | Protocol / Transport | Authentication | Security Controls |
| :--- | :--- | :--- | :--- |
| **Electron Main <-> Renderer** | IPC (`ipcRenderer` / `ipcMain`) | Channel allowlist in `preload.js` | `contextIsolation: true`, `sandbox: true`, structured clone validation |
| **Renderer <-> Express Daemon** | HTTP over `127.0.0.1` | Bearer JWT (Supabase Auth) | Dynamic port allocation, CORS origin validation, in-memory rate limiting |
| **Express <-> Supabase** | HTTPS / TLS 1.3 | Service Role Key & Anon JWT | Service key isolated on server; never bundled into client ASAR |
| **Express <-> Razorpay** | HTTPS / TLS 1.3 | HTTP Basic (`keyId:keySecret`) | Timing-safe HMAC-SHA256 signature checks; raw body buffer validation |
| **Express <-> OpenRouter** | HTTPS / TLS 1.3 | Bearer API Key | Deterministic pre-provider regex guards; solution leakage blocking |
| **Express <-> Local Sandbox** | Local OS Process (`spawn`) | OS-level permissions | Ephemeral workspace directories, 5000ms hard timeout, env scrubbing |

# RE-SYNC — AS-IS ARCHITECTURE AND DATA FLOW

**Document ID:** `DOC-RESYNC-ARCH-003`  
**Classification:** Observed System Architecture Specification  
**Author:** Coordinated Senior Engineering Team  
**Date:** October 14, 2026  
**Status:** Verified Against Repository  

---

## 1. Overall System Architecture (As-Is)

The Re-Sync application is structured as an Electron desktop wrapper around a local Express.js backend and local HTML/JS single-page views, communicating with external cloud services (Supabase and Razorpay).

```mermaid
flowchart TD
    subgraph ClientDevice ["Client Local Machine (Untrusted Boundary)"]
        subgraph ElectronHost ["Electron Desktop Runtime (v31.0.0)"]
            MainProc["Electron Main Process<br/>(main.js)"]
            PreloadBridge["Preload Script<br/>(preload.js / ContextBridge)"]
            RendererView["Renderer Process<br/>(file:// HTML/CSS/JS)"]
            
            MainProc -- "forks child process" --> LocalServer["Local Express Backend<br/>(src/server.js)"]
            MainProc -- "loads window" --> RendererView
            PreloadBridge -- "ipcRenderer.invoke" --> MainProc
            RendererView -- "window.resync" --> PreloadBridge
            RendererView -- "HTTP fetch (localhost:PORT)" --> LocalServer
        end
        
        LocalStorage[("Local Storage<br/>(Tokens, Progress, Positions)")]
        RendererView <--> LocalStorage
        DotEnv[(".env file<br/>(Local Credentials)")]
        LocalServer <--> DotEnv
    end

    subgraph ExternalCloud ["External Cloud Services (Public Internet)"]
        SupabaseAuth["Supabase Auth Service<br/>(REST /auth/v1/*)"]
        SupabasePostgres[("Supabase PostgreSQL DB<br/>(profiles, entitlements)")]
        RazorpayGateway["Razorpay Payment Gateway<br/>(api.razorpay.com)"]
        DiscordGateway["Discord Gateway<br/>(IPC Local Socket)"]
    end

    %% External Interactions
    RendererView -- "REST Auth (Anon Key)" --> SupabaseAuth
    LocalServer -- "Admin DB Operations (Service Role Key)" --> SupabasePostgres
    LocalServer -- "Create Order (Basic Auth: Key+Secret)" --> RazorpayGateway
    RendererView -- "Checkout Modal (SDK)" --> RazorpayGateway
    MainProc -. "Rich Presence" .-> DiscordGateway
    RazorpayGateway -. "x Webhook (Unreachable localhost) x" .-> LocalServer
```

---

## 2. Electron Process & IPC Boundaries

The Electron architecture isolates the Node.js runtime from the browser rendering context using Chromium sandboxing, context isolation, and IPC bridges.

```mermaid
flowchart LR
    subgraph RendererContext ["Renderer Process (Untrusted Chromium Context)"]
        UI["DOM & UI Logic<br/>(menu.html, scenario.js, etc.)"]
        ApiHelper["window.ResyncApi<br/>(api-client.js)"]
        AuthHelper["window.ResyncAuth<br/>(supabase-auth.js)"]
        NotifyHUD["window.showNotification<br/>(notify.js)"]
    end

    subgraph ContextBoundary ["Context Bridge (contextIsolation: true)"]
        Bridge["window.resync API<br/>(preload.js)"]
    end

    subgraph MainContext ["Electron Main Process (Privileged Node.js Context)"]
        Main["main.js<br/>Window, Lifecycle, Security Guards"]
        IPC1["ipcMain.handle('get-server-port')"]
        IPC2["ipcMain.handle('get-crash-path')"]
        IPC3["ipcMain.handle('open-external')"]
        IPCDrop["[UNHANDLED]<br/>ipcRenderer.send('discord-update')"]
    end

    subgraph ChildProcess ["Child Process (forked)"]
        Server["src/server.js<br/>Express Service (Port 3000-3050)"]
    end

    UI --> ApiHelper
    ApiHelper --> Bridge
    Bridge -- "IPC Invoke" --> IPC1
    Bridge -- "IPC Invoke" --> IPC2
    Bridge -- "IPC Invoke" --> IPC3
    Bridge -. "IPC Send (Dead End)" .-> IPCDrop
    Main -- "fork() + stdio pipe" --> Server
    ApiHelper -- "HTTP fetch(http://localhost:PORT)" --> Server
```

### Process Isolation Evaluation
- **`contextIsolation: true`**: Confirmed in [`main.js:159`](file:///c:/Resync-App/main.js#L159). The renderer cannot access Node.js primitives or Electron internal objects directly.
- **`nodeIntegration: false`**: Confirmed in [`main.js:160`](file:///c:/Resync-App/main.js#L160). Global `require` and `process` are not exposed to renderer JavaScript.
- **`sandbox: true`**: Confirmed in [`main.js:161`](file:///c:/Resync-App/main.js#L161). The renderer runs within the OS-level Chromium sandbox.
- **Protocol & Navigation Controls**:
  - `will-navigate`: Blocked for all non-`file://` URLs; delegated to `shell.openExternal` ([`main.js:168-173`](file:///c:/Resync-App/main.js#L168-L173)).
  - `setWindowOpenHandler`: Blocks all window opens, allowing only `http:` and `https:` schemes to open externally via default system browser ([`main.js:176-188`](file:///c:/Resync-App/main.js#L176-L188)).
  - `open-external` IPC: Validates URL protocol (`http:` or `https:`) before calling `shell.openExternal`, mitigating protocol smuggling attacks ([`main.js:215-233`](file:///c:/Resync-App/main.js#L215-L233)).

---

## 3. Application Startup & Backend Supervision Lifecycle

The application enforces a sequential, health-checked startup sequence to guarantee the backend is operational before the user interface is displayed.

```mermaid
sequenceDiagram
    autonumber
    actor User as User / OS
    participant Main as Electron main.js
    participant Port as net.createServer()
    participant Child as child_process.fork(server.js)
    participant Health as http://localhost:PORT/health
    participant Win as BrowserWindow (index.html)

    User->>Main: Launch Re-Sync
    Main->>Main: app.requestSingleInstanceLock()
    alt Lock acquired
        Main->>Port: findFreePort(3000)
        Port-->>Main: Returns free port (e.g. 3000)
        Main->>Child: spawnServer(port) [forks src/server.js]
        activate Child
        Child->>Child: dotenv.config() + verify secrets
        Child->>Child: app.listen(port)
        loop Poll Health (every 250ms, max 15s)
            Main->>Health: GET /health
            alt Responsive (HTTP 200)
                Health-->>Main: { status: "ok", uptime: ... }
            else Connection Refused / Error
                Main->>Main: Backoff retry
            end
        end
        Main->>Win: createWindow() [loadFile('src/index.html')]
        deactivate Child
    else Lock failed (second instance)
        Main->>Main: app.quit()
    end
```

### Auto-Restart & Teardown Mechanisms
- **Crash Recovery**: If `src/server.js` exits unexpectedly, `main.js` catches the `exit` event. If `hasAttemptedRestart` is false, it attempts to respawn the server once. If it crashes a second time, it displays an error modal via `dialog.showErrorBox` ([`main.js:111-127`](file:///c:/Resync-App/main.js#L111-L127)).
- **Graceful Shutdown**: On `app.before-quit`, `main.js` sets `isQuitting = true` and invokes `serverProcess.kill()` to ensure no orphan Node.js background processes remain bound to ports ([`main.js:263-271`](file:///c:/Resync-App/main.js#L263-L271)).

---

## 4. Authentication & Session Lifecycle

Authentication runs entirely from the renderer using direct HTTPS REST calls to the Supabase Auth server, saving session tokens to browser `localStorage`.

```mermaid
sequenceDiagram
    autonumber
    actor User as Operator
    participant Login as login.html
    participant Auth as supabase-auth.js
    participant SupaAuth as Supabase Auth (/auth/v1/*)
    participant Main as Electron main.js
    participant Storage as localStorage

    alt Email & Password Sign In
        User->>Login: Submit Email & Password
        Login->>Auth: signInWithPassword(email, pass)
        Auth->>SupaAuth: POST /auth/v1/token?grant_type=password (with anon key)
        SupaAuth-->>Auth: 200 OK { access_token, refresh_token, expires_in, user }
        Auth->>Storage: saveSession({ access_token, refresh_token, expires_at, user })
        Auth-->>Login: { ok: true, user }
        Login->>Login: window.location.href = redirectTarget (menu.html)
    else OAuth Sign In (GitHub / Google)
        User->>Login: Click GitHub / Google
        Login->>Auth: signInWithProvider('github')
        Auth->>Main: openExternal(https://uelikouhbyiflbohnyrv.supabase.co/auth/v1/authorize?...)
        Main->>User: Opens Default System Browser for OAuth
        User->>SupaAuth: Authorize App
        SupaAuth->>Main: Redirects to resync://auth-callback#access_token=...
        Main->>Login: webContents.send('auth-callback', url)
        Login->>Auth: listenForAuthCallback(result)
        Auth->>Storage: saveSession(...)
        Login->>Login: window.location.href = redirectTarget
    else Dev Operator Mode
        User->>Login: Submit Operator Codename
        Login->>Auth: signInAsOperator(name)
        Auth->>Storage: Verify __resync_dev_operator_enabled flag
        Auth->>Storage: saveSession(mockUserSession)
        Login->>Login: window.location.href = redirectTarget
    end
```

---

## 5. Payment Processing & Entitlement Lifecycle

The payment workflow spans client UI, local backend, Razorpay cloud services, and Supabase database.

```mermaid
sequenceDiagram
    autonumber
    actor User as Operator
    participant Menu as menu.html
    participant Payment as payment.html
    participant LocalAPI as Local Express (server.js)
    participant RZP as Razorpay API (api.razorpay.com)
    participant SupaDB as Supabase DB (entitlements)

    User->>Menu: Click Scenario SCN-002 (C Vortex)
    Menu->>LocalAPI: GET /api/client/entitlement (Bearer JWT)
    LocalAPI->>SupaDB: SELECT FROM entitlements WHERE user_id = JWT.sub AND is_active = true
    alt Entitlement Active
        SupaDB-->>LocalAPI: { plan_id: "specialist_monthly", expires_at: ... }
        LocalAPI-->>Menu: { clearance: "SPECIALIST" }
        Menu->>User: Navigate to scenario.html?id=c
    else Entitlement Inactive or Expired
        SupaDB-->>LocalAPI: No active entitlement
        LocalAPI-->>Menu: { clearance: "GUEST" }
        Menu->>Payment: Redirect to payment.html?reason=upgrade_required
    end

    User->>Payment: Click "LAUNCH RAZORPAY CHECKOUT"
    Payment->>LocalAPI: POST /api/client/create-order { planId: "specialist_monthly", userId }
    LocalAPI->>LocalAPI: Lookup PLAN_CATALOG (amount: 99900 paise, currency: INR)
    LocalAPI->>RZP: POST /v1/orders (Basic Auth: KEY_ID + KEY_SECRET)
    RZP-->>LocalAPI: { id: "order_xyz", amount: 99900, currency: "INR" }
    LocalAPI-->>Payment: { order_id, amount, currency, key_id }
    
    Payment->>RZP: Open Razorpay Checkout Modal (SDK)
    User->>RZP: Complete Test/Live Payment
    RZP-->>Payment: handler(response) { razorpay_order_id, razorpay_payment_id, razorpay_signature }

    Payment->>LocalAPI: POST /api/client/verify-payment { order_id, payment_id, signature, user_id }
    LocalAPI->>LocalAPI: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
    LocalAPI->>LocalAPI: crypto.timingSafeEqual(generated, signature)
    alt Signature Valid
        LocalAPI->>SupaDB: INSERT INTO entitlements (user_id, plan_id, order_id, payment_id, expires_at: NOW() + 30d, is_active: true)
        SupaDB-->>LocalAPI: 201 Created
        LocalAPI-->>Payment: { success: true, plan_id: "specialist_monthly", expires_at }
        Payment->>User: Display Success HUD & Grant Clearance
    else Signature Invalid
        LocalAPI-->>Payment: 400 Bad Request { error: "Payment signature verification failed" }
    end
```

---

## 6. Scenario Simulation & Heuristic Execution Model

Re-Sync executes user code **without compiling or executing Python or C directly**. All evaluation is simulated in JavaScript using structural AST/regex pattern matching.

```mermaid
flowchart TD
    UserCode["Student / Operator Code Input<br/>(Monaco/Textarea in scenario.html)"]
    RunClick["Click 'RUN BEHAVIORAL SUITE'"]
    
    subgraph ExecutionEngine ["Simulated Execution Pipeline (scenario-data.js)"]
        Strip["stripComments(rawCode, language)"]
        AnalyzeSecurity["analyzeCodeSecurity(node, code)<br/>Regex scan for dangerous patterns (eval, exec, buffer overrun)"]
        CalcExploit["Calculate Real-time Exploit Rate (0% - 100%)"]
        
        Executor["currentNode.executor(code)<br/>Constructs JS synthetic emulator function"]
        RunTests["window.ResyncEvaluator.runTest(syntheticFn, inputs, expected, validator)"]
    end
    
    subgraph ResultsHUD ["Scenario Interface HUD (scenario.js)"]
        TestResults["Render Test Case Cards (Pass/Fail, Duration)"]
        ThreatHUD["Update Live Threat Matrix HUD & Audio Feedback"]
        Cascade["Cascade Failure Propagation to Dependent Nodes"]
        Progress["Save Progress to localStorage & Supabase User Metadata"]
    end

    UserCode --> RunClick
    RunClick --> Strip
    Strip --> AnalyzeSecurity
    AnalyzeSecurity --> CalcExploit
    Strip --> Executor
    Executor --> RunTests
    RunTests --> TestResults
    CalcExploit --> ThreatHUD
    TestResults --> Cascade
    Cascade --> Progress
```

### Safety & Isolation Implications
Because the simulation does not execute untrusted machine code or shell out to `python` or `gcc`, **there is zero risk of remote code execution (RCE) or process sandbox escapes from user-entered code**. The execution is completely sandboxed inside the browser's JavaScript engine.

---

## 7. Observed Architectural Vulnerabilities & Structural Flaws

### 7.1 Flaw A: Secret Exposure in Packaged Desktop Application
- **Observed Code:** [`src/server.js:46-49`](file:///c:/Resync-App/src/server.js#L46-L49) checks for `SUPABASE_SERVICE_ROLE_KEY` in `process.env`. If running in production mode (`app.isPackaged === true`), the server crashes immediately if this variable is missing.
- **Flaw:** A desktop Electron application runs on end-user machines. If the developer includes `.env` or injects `SUPABASE_SERVICE_ROLE_KEY` into the packaged build, any player can unpack `resources/app.asar` and obtain master administrator access to the entire Supabase PostgreSQL database, completely bypassing Row Level Security.
- **Conversely:** If the key is not packaged, the application crashes on startup when installed by real users.

### 7.2 Flaw B: Unreachable Webhook Endpoint
- **Observed Code:** [`src/server.js:127-198`](file:///c:/Resync-App/src/server.js#L127-L198) defines `POST /api/client/webhook`.
- **Flaw:** This endpoint binds to `http://localhost:<PORT>`. Razorpay's cloud webhook servers cannot connect to a user's private local machine. Consequently, server-to-server webhook events (`payment.captured`, `payment.failed`, `refund.processed`) will never be received or processed in this architecture.

### 7.3 Flaw C: Unauthenticated User Association in Payment Verification
- **Observed Code:** [`src/server.js:344-355`](file:///c:/Resync-App/src/server.js#L344-L355) mounts `POST /api/client/verify-payment`. It checks `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`, and `user_id`.
- **Flaw:** This route does **not** have the `requireAuth` middleware mounted. It takes `user_id` blindly from `req.body.user_id` without verifying whether the request was issued by that user or whether the JWT belongs to that user.

### 7.4 Flaw D: Client-Side Scenario Clearance Bypass
- **Observed Code:** [`src/menu.html:866-905`](file:///c:/Resync-App/src/menu.html#L866-L905) verifies entitlement before redirecting to `scenario.html?id=c`.
- **Flaw:** [`src/scenario.html`](file:///c:/Resync-App/src/scenario.html) performs no entitlement verification when loaded. A user can open DevTools or change the window URL to `scenario.html?id=c` to load and complete the paid scenario without purchasing an entitlement.

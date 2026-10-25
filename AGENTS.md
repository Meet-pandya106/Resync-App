# RE-SYNC AGENT GOVERNANCE, INVARIANTS & SYSTEM SPECIFICATION

This document establishes the binding architectural invariants, security controls, development conventions, and testing governance rules for all AI agents, automated coding assistants, and human engineers operating on the **Re-Sync** codebase.

---

## 1. Project Mission & Operational Posture

Re-Sync is an educational desktop systems-simulation platform developed as a Bachelor of Computer Applications (BCA) capstone project at RK University. It allows students to write, debug, and benchmark multi-file codebases in simulated distributed systems, operating system concepts, and cryptographic challenges across five programming languages (Python, JavaScript, Java, C, and C++).

### Operational Constraints & Invariants:
1. **Read-Only Audit by Default:** Unless explicitly authorized by the user, security reviews, forensic assessments, and architectural inspections are strictly read-only.
2. **Zero Inherent Trust:** Never assume the application is secure merely because it builds, runs, passes tests, or has zero linter errors.
3. **No Fabricated Evidence:** Never invent test execution outputs, benchmark numbers, screenshots, or vulnerability claims. All reported test results must be anchored in verified terminal commands and exit codes.
4. **Zero Secret Exposure:** Never output, log, or commit real API keys, tokens, passwords, private certificates, or customer data. Always redact discovered secrets and use environment variables.
5. **Preservation of Non-Markdown Code:** Do not delete, reset, or modify application source code (`src/`), test files (`test/`), database migrations (`supabase/migrations/`), dependency manifests (`package.json`, `package-lock.json`), or configuration files unless specifically authorized by the user.

---

## 2. Repository Structure & System Boundaries

```
c:\Resync-App\
├── main.js                     # Electron main process (lifecycle, window, dynamic port, IPC)
├── preload.js                  # Electron context bridge (contextIsolation: true, secure IPC)
├── package.json                # Dependencies, lifecycle scripts, and electron-builder config
├── .env.example                # Canonical template for environment variables
├── src/                        # Application source code
│   ├── server.js               # Local Express HTTP microservice daemon (Port 3000 / dynamic)
│   ├── index.html              # Primary desktop dashboard renderer
│   ├── scenario.html           # CodeSpace scenario challenge interface
│   ├── admin.html              # Administrative portal interface
│   ├── admin/                  # Administrative management, telemetry, and security guards
│   │   ├── guard.js            # Admin authentication, AAL2 MFA verification, and audit logging
│   │   ├── routes.js           # Protected administrative route handlers
│   │   ├── telemetry.js        # Ring buffer metrics, error counters, and memory gauges
│   │   └── validators.js       # Input schemas, pagination bounds, and query sanitizers
│   ├── challenges/             # Challenge metadata and catalog loader
│   ├── evaluator/              # Multi-language grading engine and 100-pt rubric
│   ├── runner/                 # Local ephemeral child-process execution sandbox
│   │   ├── local-sandbox.js    # Workspace creation, env scrubbing, path traversal guards
│   │   └── adapters/           # Language-specific runners (Python, JS, Java, C, C++)
│   └── services/               # Subscription manager, email delivery, AI advisor
├── supabase/                   # Database migrations and schema definitions
│   └── migrations/             # Timestamped SQL migrations defining tables and RLS policies
├── test/                       # 28 Jest automated test suites (545 passing tests)
│   ├── pentagi-assessment.test.js # Dedicated 16-test security reproduction suite
│   ├── security.test.js        # Repository security and hardening test suite
│   ├── admin-*.test.js         # Dedicated administrative test suites
│   └── *.test.js               # Unit, integration, evaluator, and runner suites
├── scripts/                    # Verification and automation scripts
│   ├── validate-catalog.js     # Validates challenge starter files and hidden test isolation
│   └── verify-release-artifact.js # Inspects release/win-unpacked/resources/app.asar
└── docs/                       # Comprehensive documentation suite
    ├── README.md               # Master documentation index
    ├── architecture/           # Architecture, security boundaries, database, APIs
    ├── development/            # Developer setup and configuration reference
    ├── testing/                # Test strategy, catalog, evidence, and security cases
    ├── reports/                # Forensic security assessment and evidence index
    ├── operations/             # Packaging, ASAR validation, troubleshooting
    └── academic/               # University capstone source documentation
```

---

## 3. Core Architectural Invariants

### 3.1 Electron Desktop Boundary
- **Process Isolation:** The renderer process must always run with `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false` in `webPreferences`.
- **Preload Encapsulation:** Renderer scripts must communicate with the main process exclusively via audited channels exposed through `contextBridge.exposeInMainWorld()` in `preload.js`. Direct Node.js access in renderer files is strictly forbidden.
- **Navigation Lockdown:** The main window must intercept non-file URLs using `webContents.on("will-navigate")` and delegate them to the system default browser via `shell.openExternal()`.
- **Popups:** Any opened windows (e.g. for Razorpay authentication) must be handled by `setWindowOpenHandler` with `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`.

### 3.2 Local Express Daemon & API Routing
- **Dynamic Port Selection:** The server must bind to port 3000 by default, falling back gracefully to ports in the range 3001–3050 if port 3000 is occupied (`findFreePort()`).
- **Ephemeral Test Ports:** Automated tests must bind to ephemeral or isolated ports (e.g. port 3008 in `test/pentagi-assessment.test.js`) to prevent collisions with running instances.
- **Fail-Closed Authentication:** Protected client routes (`/api/client/*`) must enforce `requireAuth` middleware, validating the Supabase JWT Bearer token before dispatching to handlers.
- **Administrative Guard Architecture:**
  - Standard administrative read endpoints (`/api/admin/metrics`, `/api/admin/users`, `/api/admin/telemetry`) require `role === 'admin'` AND Authenticator Assurance Level 2 (`tokenAal === 'aal2'`).
  - Sensitive administrative mutation endpoints require `sensitiveMutationGuard`, which additionally verifies a recent TOTP step-up authentication timestamp within the last 600 seconds (`maxMfaAgeSeconds: 600`).
- **Defensive Headers:** All responses must include `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy`. `X-Powered-By: Express` should be removed in production hardening.

### 3.3 Payment & Financial State Machine
- **Mode Discipline:** When `PAYMENT_MODE=test`, the platform must use Razorpay test-mode keys (`rzp_test_*`). Zero real monetary charges or production cards may be processed.
- **Server-Authoritative Pricing:** The server must look up plan prices exclusively from the authoritative `PLAN_CATALOG` (`specialist_monthly`: ₹999 / 99900 paise; `lifetime_operator`: ₹4999 / 499900 paise). Any client-supplied `amount` parameter must be discarded.
- **Timing-Safe HMAC Verification:** Razorpay payment and webhook signatures must be verified using raw request body buffers and `crypto.timingSafeEqual()` to prevent timing attacks.
- **Monotonic State Transition:** Orders may transition only forward (`created` -> `paid` or `created` -> `failed`). A `paid` order must never be overwritten or downgraded by a late failed webhook.

### 3.4 CodeSpace Sandbox Execution
- **Ephemeral Workspaces:** Each code execution run must create an isolated temporary workspace directory (`os.tmpdir()/resync-sandbox/run-<timestamp>-<rand>`) and clean it up immediately upon completion.
- **Environment Scrubbing:** Child processes must be executed with a stripped environment (`getStrippedEnvironment()`), passing only essential system paths (`PATH`, `TEMP`, `SYSTEMROOT`) and explicitly stripping all parent cloud tokens, Supabase keys, and payment credentials.
- **Path Traversal Guards:** File unpacking (`unpackWorkspaceFiles()`) must reject absolute paths, `..` traversals, drive letters, null bytes, and collisions with reserved harness files (`harness.py`, `harness.js`, `Runner.java`, `main.exe`). File count is capped at 50, and individual file size is capped at 64KB.
- **Hard Execution Limits:** Processes must be terminated via process-tree kill (`taskkill /F /T` on Windows or `SIGKILL` on POSIX) after a strict 5000ms timeout (`DEFAULT_TIMEOUT_MS`). Output buffers are capped at 64KB (`MAX_OUTPUT_BYTES`).

### 3.5 Architect AI Mentorship Anti-Leak Controls
- **Socratic Fallback:** The AI Advisor (`src/services/ai-advisor.js`) must provide conceptual hints and debugging suggestions. It must never output complete functional implementations or challenge solutions.
- **Pre-Provider Inspection:** Submissions must pass through deterministic regex and structural compliance guards (`src/services/architect-policy.js`) before reaching the upstream LLM API. If a solution demand is detected, the request is intercepted locally and replaced with a Socratic hint without consuming external LLM tokens.

---

## 4. Testing Standards & Execution Guidelines

### 4.1 Master Operational Baseline
- **Baseline Count:** Exactly **28 test suites** and **545 passing tests** (`npm test`).
- **Dedicated Security Suite:** Exactly **16 passing tests** in `test/pentagi-assessment.test.js`.
- **Pass Rate Expectation:** 100% pass rate across all suites.
- **Test Integrity:** Never disable, skip, or delete a failing test to simulate a passing build. If a test fails, investigate and report the exact defect.

### 4.2 Lifecycle Scripts (`package.json`)
- `npm start`: Launches the Electron desktop shell (`electron .`).
- `npm run server`: Runs the local Express backend daemon (`node src/server.js`).
- `npm test`: Executes the complete Jest test suite (`jest`).
- `npm run test:security`: Executes security test suites.
- `npm run test:evaluator`: Tests the 100-pt evaluation engine.
- `npm run test:runner`: Tests the child-process execution sandbox.
- `npm run test:ai`: Tests the Socratic AI advisor and anti-leak filters.
- `npm run test:api`: Tests API route controllers and validation.
- `npm run test:catalog`: Tests challenge starter files and packaging.
- `npm run verify:catalog`: Validates challenge catalogs across all tiers (`node scripts/validate-catalog.js`).
- `npm run verify:release`: Inspects packaged ASAR release archives (`node scripts/verify-release-artifact.js`).
- `npm run dist`: Builds the production installer using `electron-builder`.

---

## 5. Security Audit Policy & Governance Specification

When performing security assessments, threat modeling, or code reviews:
1. **Evidence-Driven Assessment:** Every finding must be anchored in verified facts and verifiable source code or configuration.
2. **Finding Register Discipline:** The authoritative findings ledger contains 5 confirmed open findings on commit `a02c1f9a`:
   - `SEC-001`: Client metadata fallback in administrative role assignment (CVSS 4.8 Medium).
   - `SEC-002`: Conditional authorization window on null-owner payment orders (CVSS 3.1 Low / 4.3 Medium alternative).
   - `SEC-003`: Outdated transitive dependencies (`follow-redirects`, `extract-zip`, and `electron` v31.7.7).
   - `SEC-004`: Missing request body defaulting on evaluator endpoint causing HTTP 500 (Low).
   - `SEC-005`: Express framework banner header disclosure (`X-Powered-By: Express`) (Informational).
3. **Disclose Testing Boundaries:** Always distinguish mocked test harnesses (Jest mocks of Supabase/Razorpay) from live external cloud infrastructure. Do not claim remote PostgreSQL RLS was tested if only local mocks ran.
4. **Distinguish Readiness Levels:** Always maintain the distinction between suitability for a controlled university capstone demonstration (Ready) and commercial public distribution (Not Ready).

---

## 6. Documentation Standards

1. **Accuracy Above Appearance:** Write factual documentation reflecting the actual implementation. Never document planned or theoretical features as completed code.
2. **Preserve Relative Links:** All markdown documentation links must use relative paths within the repository.
3. **No Secret Ingestion:** Documentation files must never contain real passwords, API keys, or JWT tokens. Use placeholders (e.g. `your_key_here`).
4. **Academic Viva Readiness:** Maintain clarity, structured tables, and clean headings to ensure documentation directly supports university project deliverables and technical examination.

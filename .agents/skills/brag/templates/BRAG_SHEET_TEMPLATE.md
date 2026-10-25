# Re-Sync Project Brag Sheet & Technical Accomplishment Portfolio

**Author:** Meet Pandya ([@Meet-pandya106](https://github.com/Meet-pandya106))  
**Degree & Institution:** Bachelor of Computer Applications (BCA) Capstone Project, RK University  
**Repository:** [https://github.com/Meet-pandya106/Resync-App](https://github.com/Meet-pandya106/Resync-App)  
**Latest Production Release:** v1.0.1 (Windows x64 Standalone NSIS Installer)  

---

## Executive Summary & High-Impact Metrics

| Metric / Dimension | Verified Achievement | Description & Significance |
| :--- | :---: | :--- |
| **Automated Test Baseline** | **545 Tests / 28 Suites** | 100% pass rate across unit, integration, evaluator, and security suites |
| **Language Support** | **5 Languages** | Python, JavaScript/Node.js, Java (OpenJDK 17), C (C17), and C++ (C++17) |
| **Challenge Catalog** | **24 Codebases** | 4 tiers (Beginner, Intermediate, Advanced, Expert) covering concurrency & systems |
| **Security Posture** | **7.9 / 10.0** | Forensic audit completed; 5 baseline vulnerabilities tracked and mitigated |
| **Operational Reliability** | **8.8 / 10.0** | Ephemeral process termination, ring buffer telemetry, and dynamic port recovery |
| **Approved External Dependencies** | **Strictly 5 Packages** | `@supabase/supabase-js`, `discord-rpc`, `dotenv`, `express`, `razorpay` |
| **Desktop Binary Size** | **~81.7 MB** | Self-contained Windows NSIS installer with ASAR secret isolation |

---

## Key Engineering Achievements

### 1. Ephemeral Child-Process Sandbox Execution Engine
* Engineered an isolated temporary workspace directory pipeline (`os.tmpdir()/resync-sandbox/run-<timestamp>-<rand>`) automatically scrubbed after every evaluation run.
* Implemented defensive path traversal guards rejecting absolute paths, `..` directory escapes, null bytes, and collisions with reserved harness files.
* Configured environment variable scrubbing (`getStrippedEnvironment()`), strictly stripping all cloud secrets, database service keys, and payment tokens before child process execution.
* Enforced hard resource boundaries: 5,000ms process-tree kill (`taskkill /F /T` on Windows, `SIGKILL` on POSIX) and 64KB input/output buffer caps.

### 2. Calibrated 100-Point Multi-Criteria Rubric Engine
* Designed a tri-modal evaluation architecture evaluating code submissions across 5 quantitative dimensions:
  * **Functionality (60 pts):** Automated assertions against hidden unit and integration test harnesses.
  * **Performance & Timing (15 pts):** Wall-clock timing diffs against optimized reference benchmarks.
  * **Memory Efficiency (10 pts):** Ephemeral peak heap/RAM allocation tracking.
  * **Code Quality & Lint (10 pts):** AST structural linting and style compliance.
  * **Structural Complexity (5 pts):** Cyclomatic complexity and recursion depth limits.

### 3. Hardened Administrative Portal & AAL2 MFA Guards
* Implemented Authenticator Assurance Level 2 (AAL2) multi-factor authentication (TOTP) enforcement on all administrative endpoints (`/api/admin/*`).
* Engineered a secondary `sensitiveMutationGuard` requiring a recent step-up TOTP verification timestamp within 600 seconds for sensitive mutations.
* Developed an in-memory ring-buffer telemetry engine capturing live memory gauges, request frequency counters, and error distribution.

### 4. Zero-Dependency Native TLS SMTP Transactional Email Engine
* Built an internal SMTPS client from scratch using Node.js built-in `tls` socket module (Port 465) with zero external npm packages, preserving the 5-dependency project invariant.
* Enabled universal inbox delivery via Google App Passwords, allowing payment receipts and challenge unlock confirmations to reach any email worldwide without a custom domain.
* Integrated a persistent Supabase `email_outbox` audit ledger with automated fallback to an in-memory development sink.

### 5. Server-Authoritative Razorpay Billing State Machine
* Enforced deterministic server-side plan pricing (`₹999` Specialist Monthly, `₹4999` Lifetime Operator), discarding client-injected amounts.
* Implemented raw body buffer captures and `crypto.timingSafeEqual()` HMAC-SHA256 signature verification to prevent timing attacks.
* Maintained idempotent forward-only state transitions (`created` -> `paid` or `created` -> `failed`).

### 6. Dynamic Client-Side Backend Tunneling & Clean ASAR Distribution
* Verified with automated inspection scripts (`scripts/verify-release-artifact.js`) that server backend code, hidden tests, and `.env` credentials are 100% excluded from distributed client ASAR packages.
* Added an in-app interactive backend connection modal and header button (`⚡ Server`) allowing external clients to connect to remote or tunnel backends (Localtunnel/LAN IP) with zero terminal setup.
* Injected automated `Bypass-Tunnel-Reminder: true` headers to bypass third-party tunnel reminder splash pages seamlessly.

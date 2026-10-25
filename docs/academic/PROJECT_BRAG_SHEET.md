# Re-Sync Project Brag Sheet & Technical Accomplishment Portfolio

**Author:** Meet Pandya ([@Meet-pandya106](https://github.com/Meet-pandya106))  
**Degree Program:** Bachelor of Computer Applications (BCA) Final Year Capstone Project  
**Institution:** RK University  
**Academic Year:** 2025–2026  
**Repository:** [https://github.com/Meet-pandya106/Resync-App](https://github.com/Meet-pandya106/Resync-App)  
**Distribution Release:** v1.0.1 Windows x64 NSIS Installer  

---

## 1. Executive Summary & Core Quantifiable Metrics

Re-Sync is an educational desktop systems-simulation platform designed to give computer science students hands-on practice inspecting, debugging, refactoring, and verifying distributed systems, cryptographic protocol implementations, and concurrent algorithms across five programming languages.

| Dimension | Metric | Details |
| :--- | :---: | :--- |
| **Automated Test Baseline** | **545 Tests / 28 Suites** | 100% pass rate in Jest (`npm test -- --runInBand`) in ~26 seconds |
| **Language Coverage** | **5 Languages** | Python 3.10+, JavaScript/Node.js, Java 17+, C (C17), and C++ (C++17) |
| **Challenge Catalog** | **24 Codebases** | 4 difficulty tiers: Beginner (6), Intermediate (6), Advanced (6), Expert (6) |
| **Forensic Security Rating** | **7.9 / 10.0** | Comprehensive threat model and forensic vulnerability ledger (SEC-001 to SEC-005) |
| **Operational Resilience** | **8.8 / 10.0** | Dynamic port allocation (3000-3050), 5000ms tree kill, ring buffer telemetry |
| **Dependency Hygiene** | **Strictly 5 Dependencies** | `@supabase/supabase-js`, `discord-rpc`, `dotenv`, `express`, `razorpay` |
| **Desktop Binary Size** | **~81.7 MB** | Self-contained Windows NSIS installer (`release/Re-Sync Setup 1.0.0.exe`) |

---

## 2. Technical Feats & Architecture Highlights

### 2.1 Ephemeral Child-Process Execution Sandbox
* **Zero-Cloud Local Grading:** Submissions execute locally in temporary directories (`os.tmpdir()/resync-sandbox/run-<id>`) scrubbed immediately upon test completion.
* **Environment Scrubbing (`getStrippedEnvironment`):** Child processes run with an isolated environment passing only essential system paths (`PATH`, `TEMP`, `SYSTEMROOT`), stripping all parent cloud tokens, Supabase keys, and payment credentials.
* **Jailbreak & Traversal Defense:** Unpacker rejects absolute paths, `..` directory escapes, drive letters, and collisions with reserved harness files (`harness.py`, `harness.js`, `Runner.java`, `main.exe`). File count is capped at 50, and file size is capped at 64KB.
* **Process-Tree Termination:** Enforces a hard 5,000ms timeout using recursive process-tree termination (`taskkill /F /T` on Windows, `SIGKILL` on POSIX) to prevent runaway infinite loops or fork bombs.

### 2.2 Tri-Modal 100-Point Evaluation Engine
* **Quantitative Rubric:** Evaluates code against 5 calibrated criteria:
  1. **Functionality (60%):** Validated against hidden test harnesses.
  2. **Performance / Timing (15%):** Benchmarked against reference solutions.
  3. **Memory Efficiency (10%):** Peak heap and RSS usage tracking.
  4. **Code Quality / Lint (10%):** AST structural and stylistic analysis.
  5. **Structural Complexity (5%):** Cyclomatic complexity and recursion depth analysis.

### 2.3 Hardened Administrative Architecture & AAL2 MFA
* **MFA Level 2 (AAL2):** Administrative endpoints require both administrative role assignment and Authenticator Assurance Level 2 (`tokenAal === 'aal2'`) via TOTP multi-factor verification.
* **Sensitive Mutation Guard:** Sensitive administrative mutations require `sensitiveMutationGuard`, requiring a step-up TOTP verification timestamp within the last 600 seconds.
* **Telemetry Engine:** In-memory ring buffer tracking memory gauges, error frequency counters, and uptime telemetry.

### 2.4 Zero-Dependency Native TLS SMTP Email Engine
* **Direct SMTPS over Port 465:** Implemented a full RFC 5321 / RFC 8314 SMTP client using Node.js built-in `tls` socket module without any third-party npm packages (e.g. Nodemailer).
* **Universal Inbox Delivery:** Uses Google App Passwords (`smtp.gmail.com:465`) to deliver transactional payment receipts and challenge unlock confirmations to any email address worldwide without domain restrictions.
* **Persistent Outbox Ledger:** Outbound transactions are recorded in Supabase `email_outbox` with automated fallback to an in-memory development sink.

### 2.5 Server-Authoritative Razorpay Billing State Machine
* **Server Pricing Authority:** Server looks up prices exclusively from the internal `PLAN_CATALOG` (`specialist_monthly`: ₹999; `lifetime_operator`: ₹4999), rejecting any client-injected amount.
* **Timing-Safe HMAC:** Verification uses raw body request buffers and `crypto.timingSafeEqual()` to eliminate timing attack vectors.
* **Monotonic States:** Transition rules enforce forward-only states (`created` -> `paid`), ensuring late failed webhooks cannot downgrade active subscriptions.

### 2.6 Dynamic Client-Side Backend Tunneling & Clean ASAR Distribution
* **ASAR Cleanliness Audit:** Automated scripts (`scripts/verify-release-artifact.js`) prove that server code, evaluation rubrics, administrative routes, and secrets are 100% excluded from distributed client ASAR bundles.
* **In-App Backend Connection Modal:** Integrated an interactive connection modal and header button (`⚡ Server`) allowing external client installations to connect to remote or tunnel backends (Localtunnel/LAN IP) with zero terminal commands.
* **Localtunnel Bypass Header:** Configured automated `Bypass-Tunnel-Reminder: true` request headers to ensure seamless connection without third-party warning screens.

---

## 3. Resume & Portfolio Highlights

* **Full-Stack Desktop & Systems Engineering:** Designed and built a multi-process Electron and Express platform with dynamic port discovery, secure IPC context bridges, and ephemeral sandboxing across 5 programming languages.
* **Cybersecurity & Threat Modeling:** Conducted an evidence-based forensic security assessment, tracked vulnerabilities using CVSS v3.1 scoring, and implemented defense-in-depth mitigations including AAL2 TOTP guards and timing-safe cryptography.
* **Protocol & Network Implementation:** Engineered a zero-dependency native TLS SMTP socket client (Port 465) for transactional email delivery and dynamic HTTP proxy tunneling for multi-machine demonstrations.
* **Test Automation & CI/CD:** Developed 28 Jest test suites with 545 passing tests, automated packaging with electron-builder, and configured GitHub Actions workflows for continuous integration and automated Windows release distribution.

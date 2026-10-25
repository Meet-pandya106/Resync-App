# Re-Sync: Academic Project Technical Source Document

**Academic Institution:** RK University — Faculty of Computer Applications  
**Academic Program:** Bachelor of Computer Applications (BCA) — Final Year Capstone Project  
**Project Title:** Re-Sync: Interactive Real-Time Cyber-Sync Systems Simulation Platform  
**Document Classification:** Academic Technical Source Document & Viva Preparation Reference  
**Baseline Commit:** `a02c1f9a3d2a5ac737c230e39716cb866225a607`  

---

## 1. Project Title & Overview
Re-Sync is an educational desktop systems-simulation platform designed to give computer science students and engineers hands-on practice inspecting, debugging, refactoring, and verifying distributed systems, cryptographic flows, and concurrent algorithms across five programming languages (Python, JavaScript, Java, C, and C++). Re-Sync couples an **Electron** desktop shell with a local **Node.js/Express** microservice daemon, an ephemeral child-process execution sandbox, a **Supabase** backend (GoTrue Auth and PostgreSQL persistence), and a **Razorpay** billing integration.

---

## 2. Problem Statement
Traditional computer science curricula teach distributed algorithms, memory safety, and concurrent programming theoretically due to the high infrastructure costs and complexity of hosting multi-tenant remote code execution servers. Existing commercial platforms (e.g. LeetCode, HackerRank) evaluate code in remote black-box environments with significant network latency, limited multi-file project simulation, and no offline capabilities. Students lack an accessible, zero-cloud-cost simulation environment where they can safely break, debug, and benchmark faulty systems code directly on their own workstations.

---

## 3. Project Objectives
1. **Local Multi-Language Execution:** Enable zero-latency local code compilation and execution across 5 programming languages using ephemeral child processes.
2. **Multi-Modal Grading:** Evaluate submissions across five quantitative dimensions: Functionality (60%), Performance/Timing (15%), Memory Efficiency (10%), Code Quality/Lint (10%), and Structural Complexity (5%).
3. **Rigorous Security Boundaries:** Enforce process isolation between Electron's renderer and main processes, strip parent environment variables before executing user code, and enforce AAL2 multi-factor authentication for administrative operations.
4. **Server-Authoritative Billing:** Implement a commercial-grade Razorpay billing flow enforcing authoritative server pricing and timing-safe webhook reconciliation.
5. **Architect AI Socratic Guidance:** Provide conversational debugging assistance via LLM integration while deterministically blocking direct solution disclosures.

---

## 4. Project Scope
- **In Scope:** Desktop client application, local Express HTTP daemon, administrative management framework, multi-file code execution runner, challenge catalog loading, Supabase GoTrue authentication, PostgreSQL data persistence, Razorpay payment processing, and release packaging.
- **Out of Scope:** Multi-tenant shared cloud runner clusters (Docker/Kubernetes workers), live production banking transactions, and third-party mobile applications.

---

## 5. Target Users & Stakeholders
1. **Computer Science Students:** Practice distributed systems debugging and concurrency challenges locally without cloud subscription fees.
2. **Software Engineers:** Benchmark algorithms, test memory efficiency, and prepare for systems-engineering technical interviews.
3. **University Faculty & Examiners:** Inspect calibrated scoring rubrics, review automated test evidence, and verify student project implementations during capstone viva examinations.
4. **Platform Administrators:** Monitor system health, review error rates, and manage user roles via authenticated administrative dashboards.

---

## 6. Functional Requirements
- **FR-01 (Authentication):** Users can register, log in, recover passwords, and manage sessions using Supabase GoTrue Auth.
- **FR-02 (Catalog Browsing):** Users can browse 24 canonical coding challenges across 4 difficulty tiers (Beginner, Intermediate, Advanced, Expert).
- **FR-03 (CodeSpace Workspace):** Multi-file code editor supporting up to 50 files per challenge, with syntax highlighting and local file editing.
- **FR-04 (Automated Evaluation):** One-click code submission that triggers local child-process compilation, test execution, and rubric grading.
- **FR-05 (AI Diagnostic Assistance):** Contextual Socratic hints for syntax errors, deadlock diagnostics, and algorithmic complexity.
- **FR-06 (Subscription Upgrades):** Seamless checkout flow for the Specialist Monthly plan (₹999) via Razorpay.
- **FR-07 (Admin Telemetry):** Authenticated administrative dashboard providing memory gauges, request counts, and error logs behind AAL2 MFA.

---

## 7. Non-Functional Requirements
- **NFR-01 (Performance):** Local challenge evaluation must return results within 5,000ms.
- **NFR-02 (Security):** Strict separation between Electron renderer and Node.js primitives (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`).
- **NFR-03 (Reliability):** 100% pass rate across all 28 automated test suites (545 tests).
- **NFR-04 (Portability):** Compatible with Windows 10/11, macOS 12+, and Ubuntu 22.04 LTS.
- **NFR-05 (Maintainability):** Modular architecture separating presentation, daemon routing, execution sandboxes, and cloud persistence.

---

## 8. Hardware & Software Requirements
- **Developer Host Machine:** 64-bit x86 or ARM processor (Intel Core i5 / AMD Ryzen 5 / Apple M1), 8 GB RAM minimum (16 GB recommended), 5 GB free disk space.
- **Software Dependencies:** Node.js v20+ (tested on v24.x), npm v10+, Python 3.10+, OpenJDK 17+, GCC/G++ supporting C17/C++17.

---

## 9. Technology Stack

| Layer | Technology | Version | Justification |
| :--- | :--- | :--- | :--- |
| **Desktop Shell** | Electron | `31.7.7` | Cross-platform desktop window management with Chromium & Node.js |
| **Local Daemon** | Express.js | `^4.19.2` | Lightweight, robust HTTP routing engine |
| **Persistence** | PostgreSQL / Supabase | `15.x` | Relational integrity, JSONB support, and Row Level Security |
| **Identity** | Supabase GoTrue | `^2.45.4` | Asymmetric JWT issuance and AAL2 TOTP multi-factor assurance |
| **Payment Gateway** | Razorpay SDK | `^2.9.4` | Leading Indian payment gateway supporting UPI, NetBanking, and Cards |
| **Packaging** | electron-builder | `^26.15.3` | Multi-target desktop packaging and ASAR archive bundling |
| **Testing Harness** | Jest & Supertest | `^30.5.2` | Comprehensive unit, integration, and HTTP security testing |

---

## 10. System Architecture Overview
Re-Sync operates as an embedded client-server system on the user's workstation. When the student launches Re-Sync, Electron starts `main.js`, which binds an ephemeral or standard port (3000–3050) and forks the Express server (`src/server.js`). The desktop window renders `src/index.html` within a sandboxed Chromium renderer. HTTP API requests from the frontend client communicate over `127.0.0.1` to the local daemon, which handles grading and talks upstream to Supabase and Razorpay over TLS 1.3.

---

## 11. Module Descriptions
1. **Desktop Shell (`main.js`, `preload.js`):** Window creation, crash reporting, IPC communication, and dynamic port allocation.
2. **Local Daemon (`src/server.js`):** Request validation, rate limiting, route dispatching, and error handling.
3. **Admin Subsystem (`src/admin/`):** Ring-buffer telemetry, dual-layer MFA guards (`guard.js`), and user management.
4. **Execution Runner (`src/runner/`):** Ephemeral directory creation, environment variable scrubbing, path traversal guards, and child-process execution.
5. **Grading Evaluator (`src/evaluator/`):** 100-point rubric calculation, test assertion execution, and semantic diffing.
6. **Billing Service (`src/services/subscription-manager.js`):** Order lifecycle tracking and entitlement activation.
7. **AI Advisor (`src/services/ai-advisor.js`):** Socratic guidance generator and pre-provider prompt interception.

---

## 12. Database Model & Relationships
The database consists of 6 primary relational tables in PostgreSQL:
- `auth.users`: Core identity table managed by Supabase GoTrue.
- `public.profiles`: User metadata (`id`, `full_name`, `username`, `role`).
- `public.user_roles`: Authoritative role assignment table (`user_id`, `role`).
- `public.payment_orders`: Gateway transaction records (`order_id`, `user_id`, `plan_id`, `amount`, `status`).
- `public.entitlements`: Active subscription tiers (`user_id`, `plan_id`, `is_active`, `expires_at`).
- `public.admin_audit_logs`: Immutable security audit log tracking operator access.

---

## 13. Authentication & Authorization Design
Authentication is stateless and uses asymmetric JWT tokens. Authorization is multi-tiered:
- **Standard User:** Permitted to query public scenarios and submit solutions.
- **Specialist Operator:** Activated upon payment; unlocks advanced challenges.
- **Administrator:** Accesses telemetry and management tools. Access to `/api/admin/*` endpoints strictly requires Authenticator Assurance Level 2 (AAL2 TOTP). Sensitive mutations require recent authentication within 600 seconds.

---

## 14. Payment Lifecycle & Billing Flow
1. User clicks "Upgrade" for the Specialist plan (₹999).
2. Daemon queries authoritative `PLAN_CATALOG`, creates a Razorpay order for 99,900 paise, and inserts a `created` record into `payment_orders`.
3. Client renders Razorpay Checkout frame and collects payment.
4. Client posts signature to `/api/client/verify-payment`.
5. Daemon verifies signature using `crypto.timingSafeEqual()`, updates order to `paid`, and grants 30-day active entitlement in `entitlements`.

---

## 15. CodeSpace Workflow & Evaluation Engine
User code is submitted via JSON payload to `/api/client/submissions/evaluate`. The evaluator creates an ephemeral directory in `os.tmpdir()/resync-sandbox/run-<id>`, checks relative files for path traversal payloads, strips cloud credentials from the child-process environment, executes the language-specific runner (Python, Node, Java, C, C++), applies a 5,000ms hard timeout, grades against the 100-point calibrated rubric, cleans up the workspace directory, and returns structured feedback.

---

## 16. Architect AI Advisor & Anti-Leak Controls
Re-Sync incorporates a Socratic AI diagnostic assistant. To protect academic challenge integrity, requests pass through `src/services/architect-policy.js` before reaching the LLM provider. Regex and structural filters intercept direct solution demands ("give me the answer", "write the function for me") and replace them with progressive Socratic conceptual hints (Levels 1–4) without consuming LLM API credits.

---

## 17. Security Controls & Known Baseline Defenses
- **Context Isolation:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- **Defensive Headers:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, CSP.
- **ASAR Release Hygiene:** Server code and `.env` files are excluded from packaged `app.asar`.
- **Known Baseline Findings:** As documented in `docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md`, five findings (`SEC-001` to `SEC-005`) remain open on baseline commit `a02c1f9a` and have documented proposed fixes.

---

## 18. Testing Methodology & Verified Results
- **Master Test Baseline:** Exactly **28 test suites** and **545 passing tests** (`npm test`) with a **100% pass rate**.
- **Dedicated Security Suite:** **16 passing tests** in `test/pentagi-assessment.test.js`.
- **Challenge Catalog:** **24 / 24 valid codebases** across all 4 tiers (`scripts/validate-catalog.js`).
- **ASAR Packaging Audit:** **10 / 10 checks passed** (`scripts/verify-release-artifact.js`).

---

## 19. Known Project Constraints
- **Local Sandbox Execution:** Runs as an unprivileged child process under the local OS user; lacks Linux container namespaces (Docker/gVisor).
- **Mock Testing Boundary:** Automated Jest tests mock Supabase and Razorpay APIs; live remote PostgreSQL RLS was not dynamically tested.
- **Single Workstation Scope:** Designed for local desktop single-user developer sessions.

---

## 20. Future Enhancements & Commercial Roadmap
1. Containerized worker sandboxing using Docker or gVisor for commercial multi-tenancy.
2. Upgrade Electron to active stable release line (Electron v45.x) with `@electron/fuses`.
3. Commit source code patches for open baseline findings SEC-001 and SEC-002.
4. Dynamic testing of live remote Supabase RLS policies.

---

## 21. Development & Execution Workflow
- Install dependencies: `npm install`
- Copy environment template: `cp .env.example .env`
- Run desktop app: `npm start`
- Run master test suite: `npm test`
- Build release package: `npm run dist`
- Verify package: `npm run verify:release`

---

## 22. Glossary of Technical Terms
- **AAL (Authenticator Assurance Level):** NIST standard for authentication strength; AAL1 represents single-factor (password), while AAL2 represents multi-factor (password + TOTP).
- **ASAR (Atom Shell Archive):** Electron's archive format that packages application assets into a single read-only container.
- **IDOR (Insecure Direct Object Reference):** Access control flaw where an application uses user-supplied input to access objects directly without authorization checks.
- **RLS (Row Level Security):** PostgreSQL feature allowing fine-grained security policies directly on database rows.
- **Socratic Method:** Pedagogical approach that guides students through targeted questions and hints rather than direct answers.

---

## 23. Authoritative References & Source Code Links
- [**Master Documentation Index**](../README.md)
- [**System Architecture Specification**](../architecture/SYSTEM_ARCHITECTURE.md)
- [**Security & Trust Boundaries**](../architecture/SECURITY_AND_TRUST_BOUNDARIES.md)
- [**Data Model & Supabase Reference**](../architecture/DATA_MODEL_AND_SUPABASE.md)
- [**API & Integrations Reference**](../architecture/API_AND_INTEGRATIONS.md)
- [**Test Strategy & QA Methodology**](../testing/TEST_STRATEGY.md)
- [**Test Catalog**](../testing/TEST_CATALOG.md)
- [**Test Execution Evidence**](../testing/TEST_EXECUTION_AND_EVIDENCE.md)
- [**Forensic Security Assessment Report**](../reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md)

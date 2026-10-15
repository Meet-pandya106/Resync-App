# RE-SYNC — ARCHITECTURAL OPEN DECISIONS, FORMAL ADRS & FMEA MATRIX
## Document 12: Formal Architecture Decision Records (ADRs), Risk Analysis & Evidence Gaps

**Document ID:** `DOC-RESYNC-ARCH-12`  
**Classification:** Strategic Architectural Decision Register & Governance  
**Authors:** Principal Software Architect, Application Security Architect, DevSecOps Engineer  
**Date:** October 14, 2026  
**Status:** Recommended Production Specifications (Remediated)  
**Target Repository:** `c:\Resync-App`  

---

### 1. Formal Architecture Decision Records (ADRs)

The architectural evolution of Re-Sync is governed by eight formal Architecture Decision Records (ADRs) structured in standard Nygard format.

---

#### ADR-001: Execution Sandbox Provider (Judge0 CE vs Custom gVisor Fleet)
- **Status:** **RECOMMENDED (PENDING PRODUCT OWNER SELECTION)**
- **Context:** Re-Sync requires compiling and executing untrusted student code across Python, C, C++, Java, Node.js, and Go without risking host compromise, network abuse, or secret exfiltration.
- **Decision Drivers:**
  - Need for immediate multi-language execution support within a 6-week release window.
  - Hard constraint against kernel compromise or host container breakout.
  - Lean operating budget (<$30/mo for worker compute).
  - Minimal ongoing systems maintenance for a single engineer.
- **Considered Options:**
  - *Option 1A: Self-Hosted Judge0 CE.* Deploy open-source Judge0 CE on a $15/mo Ubuntu VPS with pre-built runtimes and Docker cgroups sandboxing.
  - *Option 1B: Custom gVisor Worker Cluster.* Build a bespoke worker agent orchestrating Google gVisor (`runsc`) user-space kernel containers.
  - *Option 1C: Client-Side WebAssembly (Pyodide / Wasm).* Execute code in Electron Chromium renderer workers.
- **Decision Outcome:** Adopt **Option 1A (Self-Hosted Judge0 CE)** for Phase 1–2, abstracting all interactions behind the Common Language Runner Contract. Transition to **Option 1B (Custom gVisor Pool)** when DAU exceeds 2,500. Option 1C is rejected because hidden test vectors cannot be kept secret in client memory.
- **Consequences:**
  - *Positive:* 60+ language runtimes available immediately; zero manual compiler toolchain management; rapid time-to-market.
  - *Negative:* Judge0 introduces a REST hop (~50ms latency overhead).
  - *Mitigations:* Worker host deployed in same data center region as cloud API; Common Runner interface ensures zero client changes upon gVisor migration.
- **Compliance & Verification:** Automated sandbox penetration suite in `test/security/sandbox-exploit.test.js` validating that fork bombs, memory bombs, and outbound sockets are blocked.

---

#### ADR-002: Separation of Authoritative Cloud API from Desktop Electron Distribution
- **Status:** **RECOMMENDED (PENDING PRODUCT OWNER APPROVAL)**
- **Context:** The current repository runs `src/server.js` as a local subprocess spawned by Electron (`child_process.fork`). This design leaks backend secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`) inside client packages and prevents Razorpay from delivering webhook callbacks to localhost.
- **Decision Drivers:**
  - Elimination of critical secret leakage in public client binaries.
  - Requirement for public HTTPS endpoints to receive asynchronous Razorpay webhooks.
  - Centralized entitlement enforcement and anti-cheat protection.
- **Considered Options:**
  - *Option 2A: Hosted PaaS Container (Render / Railway / Fly.io).* Deploy the existing Express backend directly to managed cloud PaaS.
  - *Option 2B: Supabase Edge Functions (Deno).* Rewrite all route handlers into Deno TypeScript functions.
  - *Option 2C: Retain In-Client Subprocess.* Keep Express server running locally on client machine.
- **Decision Outcome:** Adopt **Option 2A (Hosted PaaS Container)**. The verified Express codebase, rate limiters, crypto verifiers, and test suite deploy to cloud PaaS with zero breaking architectural changes. Option 2C is rejected due to unacceptable security risks.
- **Consequences:**
  - *Positive:* Secrets are completely removed from client binaries; webhooks receive captured events reliably; client becomes a pure presentation layer.
  - *Negative:* Introduces a recurring hosting cost (~$7–$15/mo).
  - *Mitigations:* Free or low-cost container tiers on Render/Railway/Fly.io comfortably accommodate initial traffic.
- **Compliance & Verification:** Automated CI ASAR scanner asserting zero secret matches; integration tests verifying public webhook reception.

---

#### ADR-003: Deterministic Behavioral Test Evaluation vs. Client-Side Regex Matching
- **Status:** **RECOMMENDED (CORE ENGINEERING QUALITY BASELINE)**
- **Context:** Current scenarios evaluate code using regex checks in `src/js/scenario-data.js` (e.g. searching for `/def\s+sanitize_input/`). Students writing valid alternative solutions fail, while students submitting broken code with matching keywords pass.
- **Decision Drivers:**
  - Pedagogical credibility: users must be rewarded for functional logic, not cosmetic syntax.
  - Multi-language support: regex cannot reliably parse C pointers, C++ templates, Java generics, or Go channels.
  - Prevention of false positives and trivial bypasses.
- **Considered Options:**
  - *Option 3A: Authoritative Behavioral Test Suites.* Execute student code against visible test inputs and hidden benchmark assertions, validating stdout and exit codes.
  - *Option 3B: AST (Abstract Syntax Tree) Static Analysis.* Parse code using language-specific AST linters.
  - *Option 3C: AI LLM Grading.* Use an LLM to read student code and return PASS/FAIL.
- **Decision Outcome:** Adopt **Option 3A (Authoritative Behavioral Test Suites)**. AST analysis cannot evaluate runtime logic, and AI grading is non-deterministic and susceptible to prompt injection. Deterministic test harnesses provide mathematical certainty.
- **Consequences:**
  - *Positive:* Valid alternative solutions pass 100%; hidden tests ensure evaluation integrity; exploit rate reflects actual bug resolution.
  - *Negative:* Requires authoring test harnesses and test vectors for each scenario.
  - *Mitigations:* Standardized JSON challenge schema (`challenges/{id}.json`) automates harness generation.
- **Compliance & Verification:** Test matrix executing canonical solutions across 6 language runtimes; verification that broken code with matching keywords is rejected.

---

#### ADR-004: Two-Tier OpenRouter AI Routing Strategy (Fast Mini vs. Deep Reasoning)
- **Status:** **RECOMMENDED (PENDING PRODUCT OWNER APPROVAL)**
- **Context:** Students require pedagogical diagnostics when tests fail. Calling premium frontier models (e.g. Claude 3.5 Sonnet) on every submission is cost-prohibitive and introduces 2–3s latency.
- **Decision Drivers:**
  - Sub-second terminal feedback (<1.5s total).
  - Sustainable API economics (<$0.001 per average diagnostic call).
  - High-quality reasoning for complex edge cases and security vulnerabilities.
- **Considered Options:**
  - *Option 4A: Tiered Multi-Model Gateway.* Route standard syntax/test failures to fast, low-cost models (GPT-4o Mini or Gemini 1.5 Flash); route deep security analysis to frontier models (Claude 3.5 Sonnet).
  - *Option 4B: Frontier Only (Claude 3.5 Sonnet on every call).*
  - *Option 4C: Local SLM (Ollama / Llama 3 running on client machine).*
- **Decision Outcome:** Adopt **Option 4A (Tiered Multi-Model Gateway)** via OpenRouter. 85% of queries execute via GPT-4o Mini (~$0.0003/call), while complex security breakdowns utilize Claude 3.5 Sonnet. Option 4C is rejected because local models require high-end client GPUs and bloat the installer by 4GB+.
- **Consequences:**
  - *Positive:* 80–90% reduction in inference expenses; sub-second latency for standard hints; exceptional reasoning for security breakdowns.
  - *Negative:* Requires logic to categorize failure severity.
  - *Mitigations:* Express AI controller inspects test error types (syntax vs assertion vs security violation) to route appropriately.
- **Compliance & Verification:** Zod schema validation on all AI outputs; prompt injection fuzzing suite verifying zero grading authority.

---

#### ADR-005: Retention of Razorpay Official Sandbox for Pre-Launch & Academic Verification
- **Status:** **RECOMMENDED (BASELINE FOR PRE-LAUNCH & EVALUATION)**
- **Context:** Switching Razorpay to Live Mode requires Indian business registration, GSTIN, PAN verification, and dedicated bank accounts. For academic evaluation, open-source testing, and pre-launch verification, real money transactions are inappropriate.
- **Decision Drivers:**
  - Full cryptographic verification without requiring commercial entity formation.
  - Safe, reproducible automated payment testing in CI/CD pipelines.
  - Instant transition readiness when commercial launch is authorized.
- **Considered Options:**
  - *Option 5A: Retain Official Razorpay Test Sandbox (`rzp_test_*`).* Cryptographic HMAC verification, order generation, and 30-day entitlement flow operate identically to live mode.
  - *Option 5B: Immediate Live Mode Activation (`rzp_live_*`).* Requires real payments and business verification.
- **Decision Outcome:** Adopt **Option 5A (Retain Official Test Sandbox)**. Live mode activation is an operational toggle in `.env` (`RAZORPAY_KEY_ID=rzp_live_*`) that requires zero code changes once business KYC is finalized.
- **Consequences:**
  - *Positive:* Safe, cost-free end-to-end payment testing; evaluators can test checkout using official Razorpay mock cards and UPI handles.
  - *Negative:* Cannot collect real customer funds until live keys are configured.
  - *Mitigations:* Comprehensive pre-launch KYC checklist provided in `docs/architecture-proposal/09_IDENTITY_PAYMENTS_AND_DATABASE_GOVERNANCE.md`.
- **Compliance & Verification:** Automated HMAC test suite verifying signature verification, paise currency handling, and webhook delivery.

---

#### ADR-006: Version-Controlled Declarative Database Migrations via Supabase CLI
- **Status:** **ACCEPTED & REPOSITORY BASELINE**
- **Context:** The database schema, tables, foreign keys, and RLS policies previously existed only in the Supabase web dashboard, creating drift risk and lack of auditability.
- **Decision Drivers:**
  - Reproducibility: ability to spin up staging and local test databases with a single command.
  - Version control: tracking schema mutations and RLS policies in git history.
  - Disaster recovery: rapid restoration from clean DDL scripts.
- **Considered Options:**
  - *Option 6A: Declarative SQL Migrations in `supabase/migrations/`.* Track all DDL and RLS in git using standard Supabase CLI.
  - *Option 6B: Manual Web Dashboard Management.* Continue configuring tables via web console.
- **Decision Outcome:** Adopt **Option 6A (Declarative SQL Migrations)**. Initial migration `supabase/migrations/20261014000000_core_schema.sql` created and verified.
- **Consequences:**
  - *Positive:* Database schema is 100% reproducible; git history tracks all policy changes; automated CI testing against local Postgres.
  - *Negative:* Requires developers to generate migration scripts rather than editing tables in web UI.
  - *Mitigations:* Documented Supabase CLI workflow (`supabase db push` / `supabase db reset`).
- **Compliance & Verification:** Clean database initialization verified via `supabase db reset`; RLS test suite asserting tenant isolation.

---

#### ADR-007: Tri-Modal AI Evaluation Governance (Mode A, Mode B, Mode C)
- **Status:** **RECOMMENDED (ASSESSMENT GOVERNANCE BASELINE)**
- **Context:** Educational platforms must balance objective mathematical grading with helpful pedagogical diagnostics and qualitative simulation assessment.
- **Decision Outcome:** Establish three non-overlapping modes:
  - **Mode A (Deterministic):** Authoritative test assertions in sandboxes; 100% control over score and XP.
  - **Mode B (AI Diagnosis):** Socratic hints and root-cause analysis; STRICTLY ADVISORY (zero grading authority).
  - **Mode C (AI Rubric Assessment):** For open-ended capstones only; requires pinned Claude 3.5 Sonnet, versioned YAML rubrics, dual-pass consensus, confidence threshold ≥0.85, and manual audit queue.
- **Compliance & Verification:** Automated adversarial prompt injection fuzzing suite proving AI cannot override test outcomes.

---

#### ADR-008: Database Authorization Hardening & Submission Immutability
- **Status:** **RECOMMENDED (SECURITY REMEDIATION MANDATE)**
- **Context:** Previous policies allowed authenticated users to update `profiles.role` to admin and insert passing `submissions` directly via client SDK.
- **Decision Outcome:**
  - Separate security roles into dedicated `public.user_roles` table with zero user UPDATE grants.
  - Revoke INSERT/UPDATE/DELETE privileges on `public.submissions` and `public.leaderboard` from authenticated clients.
  - Only backend `service_role` writes verified execution results and awards XP.
- **Compliance & Verification:** Integration tests verifying that client attempts to update role or insert submissions are rejected with SQL exceptions.

---

### 2. Failure Mode and Effects Analysis (FMEA)

The following FMEA matrix identifies potential failure modes across the target architecture, assesses risk priority numbers (RPN = Severity × Occurrence × Detection, scale 1–10), and defines automated mitigations:

| Component | Potential Failure Mode | Potential Effect | S | Potential Cause | O | Detection Method | D | RPN | Recommended Prevention & Mitigation |
|---|---|---|:---:|---|:---:|---|:---:|:---:|---|
| **Profiles & RLS** | User elevates own role to `admin` | Full system compromise, unauthorized access to admin endpoints | **10** | Permissive RLS `UPDATE` policy checking only `auth.uid() = id` without column restrictions | **7** | Column mutation audit log & security test | **2** | **140** | Isolate roles in `public.user_roles`; restrict `public.profiles` updates strictly to `display_name` and `avatar_url` via column grants and `BEFORE UPDATE` trigger. |
| **Submissions & RLS** | Client inserts fabricated passing submission | Student unlocks all nodes, cheats leaderboard, bypasses learning | **9** | Direct `INSERT` permission granted to `authenticated` role on `public.submissions` | **8** | Database write provenance audit | **2** | **144** | Revoke all client `INSERT`/`UPDATE` grants on `submissions`. Submissions accepted strictly by cloud API; written only via `service_role`. |
| **Entitlements Engine** | Lifetime subscriber locked out on query | Paid customer denied access to purchased scenario | **8** | Query condition evaluates `NOW() < expires_at` on nullable column (`NULL < NOW()` is falsy) | **4** | Automated entitlement unit tests | **1** | **32** | Enforce null-safe evaluation rule: `is_active = true AND (expires_at IS NULL OR expires_at > NOW())`. |
| **Sandbox Worker** | Container breakout / Host privilege escalation | Complete host compromise, secret exfiltration | **10** | Linux kernel vulnerability (CVE in seccomp/cgroups) | **2** | Syscall audit log & host file integrity monitoring (Falco) | **4** | **80** | Run containers with `--net=none`, non-root user, read-only rootfs, and drop all Linux capabilities (`CAP_DROP=ALL`). Transition to gVisor user-space kernel. |
| **Sandbox Worker** | Fork bomb or Memory bomb (OOM) | Worker host CPU/RAM starvation, dropped jobs | **8** | Malicious student submission (`while(1) fork();`) | **7** | Container cgroups monitoring; instantaneous SIGKILL | **2** | **112** | Enforce strict cgroups v2 limits: `pids.max=64`, `memory.max=256MB`, `timeout=5s`. Container terminated in <15ms; host unaffected. |
| **AI Advisory** | Prompt Injection via student code/comments | Student attempts to override grading or extract system prompts | **6** | Malicious prompt text inside submitted code snippet | **6** | Output schema validation failure; regex alert | **3** | **108** | Enforce strict XML CDATA delimitation (`<user_code>`). AI output parsed strictly via Zod schema. AI has **zero grading authority**. |
| **Commerce Engine** | Payment verification replay or user_id tampering | Attacker credits entitlement to unauthorized account | **9** | Calling verify endpoint with stolen payment ID | **3** | Database unique constraint on `order_id` & HMAC guard | **2** | **54** | Bind `user_id = req.user.id` strictly from authenticated JWT. Mark order as `PAID` in atomic database transaction. |
| **Commerce Engine** | Dropped webhook callback | User pays but entitlement is not unlocked | **8** | Network blip during Razorpay webhook dispatch | **4** | Client-side verify fallback + hourly cron reconciler | **2** | **64** | Client verify endpoint acts as immediate confirmation; webhook provides idempotent backup. Cron reconciles pending orders. |
| **Database Ops** | Destructive drop-table script run during recovery | Irrecoverable data loss of user profiles, payments, submissions | **10** | Down-migration script containing `DROP TABLE CASCADE` | **2** | Migration review gate & CI dry-run | **2** | **40** | Enforce Forward-Only Migrations. Prohibit `DROP TABLE` in production scripts. Implement hourly S3 snapshots for recovery. |
| **Desktop Client** | ASAR archive tampering / Secret extraction | Attacker extracts service keys or hidden tests | **9** | Inspecting local files with `npx asar extract` | **8** | Automated CI ASAR secret scanning | **2** | **144** | **Decouple backend.** Client contains zero database service-role keys or payment secrets. Hidden tests reside exclusively on cloud server. |

---

### 3. Evidence Gaps & Working Assumptions

| Topic | Verified Repository Reality | Working Assumption | Risk if Assumption Fails | Mitigation Strategy |
|---|---|---|---|---|
| **Live Database Schema** | No `.sql` files were in git before migration `20261014000000_core_schema.sql`. | Production Supabase matches core schema tables. | Column name or type discrepancies could break migrations. | Execute `supabase db pull` against live instance before running production migrations. |
| **Supabase RLS Status** | Code bypassed RLS via `service_role`. Migrations enforce RLS. | Production database may have permissive RLS. | Direct client queries could bypass access controls. | Apply migration `20261014000000` with role separation and column grant restrictions. |
| **Razorpay Account Status** | Code uses test keys (`rzp_test_*`). | Merchant KYC has not been completed. | Cannot accept live Indian Rupee payments until KYC approved. | Maintain test sandbox for academic/dev evaluation; follow pre-launch KYC checklist for commercial go-live. |
| **Multi-Language Breadth** | Existing codebase contains Python Nexus and C Vortex challenges. | Launch requires both C and C++ alongside Python, Node, Java, Go. | Missing toolchains if only C++ provided. | GCC 13 container supports both `gcc -std=c17` and `g++ -std=c++17`. |
| **Recovery Mechanism** | Stated RPO < 1 hour. Default Supabase Pro is 24 hours. | Project will not pay $100/mo for enterprise PITR at launch. | 24-hour data loss if catastrophic failure occurs. | Deploy automated hourly `pg_dump` cron to S3/R2 storage ($1.00/mo). |

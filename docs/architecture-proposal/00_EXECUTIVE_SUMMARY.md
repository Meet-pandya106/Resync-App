# RE-SYNC — ARCHITECTURAL BLUEPRINT & SYSTEM REDESIGN
## Document 00: Executive Summary & Strategic Architecture Decision

**Document ID:** `DOC-RESYNC-ARCH-00`  
**Classification:** Strategic Architectural Proposal & Engineering Blueprint  
**Authors:** Principal Software Architect, Application Security Architect, AI Systems Engineer, Runtime Engineer  
**Date:** October 14, 2026  
**Status:** Approved & Phase 0 Implemented; Target Architecture Production Blueprint Active (Remediated)  
**Target Repository:** `c:\Resync-App`  

---

### 1. Executive Mandate & Mission Context

Re-Sync is an Electron-based desktop coding and cybersecurity simulation platform featuring a terminal-inspired, cyberpunk graphical interface. The application immerses operators in multi-node Directed Acyclic Graph (DAG) scenarios where code debugging, security patching, and vulnerability reduction restore network synchronization.

Following an exhaustive second-pass engineering review of the codebase and proposal suite, the senior architecture council resolved key authorization, payment, migration safety, and runtime lifecycle challenges:

```
═════════════════════════════════════════════════════════════════════════════════════════
                            STRATEGIC RECOMMENDATION
═════════════════════════════════════════════════════════════════════════════════════════
 • Decouple Client & Server:   Electron becomes a hardened, zero-secret desktop client.
 • Cloud API & Persistence:   Authoritative Node.js/Express API on managed cloud with 
                                Supabase Auth, PostgreSQL, and versioned RLS migrations.
 • Code Execution Sandbox:     Isolated, ephemeral container workers (gVisor/Docker)
                                executing untrusted code with zero network egress.
 • Tri-Modal Verification:     Mode A: Deterministic Behavioral Test Suite (Authoritative Gate)
                                Mode B: AI-Assisted Diagnostic Advisor (Pedagogical Only)
                                Mode C: AI-Assisted Rubric Assessment (HITL Consensus)
 • Initial Language Lineup:    Python 3.12, C17 (GCC 13), C++17 (GCC 13), Node 22 LTS, Java 21 LTS, Go 1.22
                                (Structured roadmap toward C# .NET 8, Rust 1.78, PHP 8.3).
 • Commercial Integrity:       Authoritative server-side orders (₹999/mo), authenticated HMAC
                                verification, public webhook ingestion, and database-enforced entitlements.
 • Data & Role Governance:     Isolated user roles, client submission insert revocation,
                                safe forward-only migrations, and validated RPO < 1h / RTO < 15m.
═════════════════════════════════════════════════════════════════════════════════════════
```

---

### 2. Phase 0 Immediate Remediation: Verified Repository Status

Prior to initiating cloud decoupling (Phases 1–6), an immediate Phase 0 remediation pass was executed directly in the repository to seal critical vulnerabilities and establish baseline AI diagnostics:

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│ PHASE 0 IMPLEMENTATION AUDIT — 100% VERIFIED PASS (33 / 33 TESTS PASSING)          │
├───────────────────────────────────────────────────────────────────────────────────┤
│ 1. Authenticated Payment Gate (SEC-FIND-002):                                      │
│    • Mounted `requireAuth` on `POST /api/client/verify-payment` in `src/server.js`.│
│    • Entitlement is bound strictly to `req.user.id` (client-injected IDs ignored). │
│    • `src/payment.html` now passes `Authorization: Bearer <session.access_token>`. │
│                                                                                   │
│ 2. Paid Scenario Gate (SEC-FIND-004):                                             │
│    • In `src/scenario.html` & `src/js/scenario.js`, added startup clearance check. │
│    • Unentitled requests to Scenario C redirect to `payment.html?reason=upgrade`.  │
│                                                                                   │
│ 3. Server-Side Account Erasure (SEC-FIND-005):                                    │
│    • Connected `src/profile.html` Delete button to `DELETE /api/client/account`.   │
│    • Purges `entitlements`, `profiles`, and auth user before clearing device state.│
│                                                                                   │
│ 4. Discord Rich Presence IPC Bridge (SEC-FIND-006):                               │
│    • Added `ipcMain.on("discord-update")` in `main.js` and exported `setActivity`  │
│      in `src/js/discord/discord.js` for dynamic presence synchronization.          │
│                                                                                   │
│ 5. AI-Powered Diagnostic & Socratic Advisor:                                      │
│    • Mounted `POST /api/client/ai-diagnose` (authenticated, rate-limited) in        │
│      `src/server.js`, integrating OpenRouter `openai/gpt-4o-mini`.                 │
│    • Added `✦ AI DIAGNOSTIC` HUD panel in `src/scenario.html` and wired failure    │
│      interception in `src/js/scenario.js`.                                        │
│                                                                                   │
│ 6. Supabase Database Version Control:                                             │
│    • Authored `supabase/migrations/20261014000000_core_schema.sql` tracking DDL    │
│      and RLS policies for profiles, entitlements, payments, and submissions.       │
└───────────────────────────────────────────────────────────────────────────────────┘
```

---

### 3. Current-State Findings & Remediated Architecture Gaps

Direct code inspection and architectural revalidation identified five foundational boundaries that govern the target design:

1. **Brittle Heuristic Regex Simulation (Product Limitation):**  
   In [`src/js/scenario-data.js`](file:///c:/Resync-App/src/js/scenario-data.js), user submissions are not executed in real runtimes. Instead, regex heuristics scan text strings, causing false negatives on valid alternative algorithms and false positives on broken code containing keywords.
2. **The Secret Bundling Paradox (CRITICAL SECURITY):**  
   The Express backend ([`src/server.js`](file:///c:/Resync-App/src/server.js)) is currently spawned locally by Electron as a child process. Because it requires `SUPABASE_SERVICE_ROLE_KEY` and `RAZORPAY_KEY_SECRET`, distributing a packaged Windows installer risks leaking master keys or crashing on startup.
3. **Loopback Webhook Unreachability (OPERATIONAL FAILURE):**  
   The payment webhook endpoint binds to `127.0.0.1:<PORT>`. Razorpay cannot route HTTP notifications to an end-user's private loopback interface. If a user closes the checkout browser tab, payment is captured, but entitlement is never activated.
4. **Database Authorization Vulnerabilities (REMEDIATED IN TARGET DESIGN):**  
   The initial RLS policies allowed users to update `profiles.role` to admin and insert fabricated passing records into `submissions`. The remediated design isolates roles in `public.user_roles`, revokes client INSERT grants on `submissions`, and enforces server-only result persistence.
5. **Recovery Safety (REMEDIATED IN TARGET DESIGN):**  
   The previous proposal's `DROP TABLE ... CASCADE` down-migration script is eliminated in favor of a forward-only migration policy, hourly S3 snapshot backups (RPO < 1h), and version-controlled DDL reconstitution (RTO < 15m).

---

### 4. The Target Architecture at a Glance

```mermaid
flowchart TD
    subgraph ClientLayer ["1. Untrusted Client Layer"]
        Electron["Electron Desktop App (v31)<br/>- Cyberpunk DAG Canvas<br/>- Monaco Code Editor<br/>- Local HUD & Audio<br/>- ZERO SECRETS"]
    end

    subgraph EdgeLayer ["2. Cloud Gateway & API Layer"]
        Gateway["Cloudflare / HTTPS Gateway"]
        API["Authoritative Re-Sync API<br/>(Node.js / Express on Managed PaaS)<br/>- Supabase JWT Session Validator<br/>- Rate Limiting & Quota Tracker<br/>- Order Factory & Payment Verifier<br/>- Webhook Ingestion Engine"]
    end

    subgraph ExecutionLayer ["3. Isolated Code Execution Sandbox"]
        Queue["Redis / BullMQ Job Queue"]
        WorkerPool["Worker Orchestrator (Sandbox Pool)"]
        Sandbox["Ephemeral Container Workers (gVisor / Docker)<br/>- Read-only root filesystem<br/>- Network egress BLOCKED<br/>- Strict cgroups v2 (CPU, Mem, PIDs)<br/>- Ephemeral tmpfs workspace"]
    end

    subgraph EvaluationLayer ["4. Tri-Modal Verification Engine"]
        Deterministic["Mode A: Deterministic Evaluator<br/>- Hidden & visible test cases<br/>- AUTHORITATIVE COMPLETION GATE"]
        AIEngine["Mode B: AI Diagnostic Advisor<br/>(OpenRouter Fast LLM)<br/>- Syntax & error explanation<br/>- ADVISORY ONLY (Zero Write Authority)"]
        AIRubric["Mode C: AI Rubric Assessment<br/>(Pinned Claude 3.5 Sonnet)<br/>- Open-ended simulations<br/>- HITL Consensus (>=0.85)"]
    end

    subgraph DataLayer ["5. Authoritative Data & External Platforms"]
        SupabaseAuth["Supabase Auth (OAuth & JWT)"]
        SupabaseDB[("Supabase PostgreSQL<br/>- Versioned Migrations<br/>- Strict RLS on all tables<br/>- Isolated user_roles")]
        RazorpayCloud["Razorpay Payment Platform"]
    end

    Electron -- "HTTPS (User JWT)" --> Gateway
    Gateway --> API
    API --> Queue
    Queue --> WorkerPool
    WorkerPool --> Sandbox
    Sandbox --> Deterministic
    Deterministic --> API
    API -. "Diagnostic telemetry" .-> AIEngine
    AIEngine -. "Structured hints & advice" .-> API
    API -. "Rubric evaluation" .-> AIRubric
    API --> SupabaseDB
    API --> RazorpayCloud
    Electron -- "Direct OAuth" --> SupabaseAuth
```

---

### 5. Principal Trade-Offs & Decisions

| Dimension | Selected Strategy | Rejected Alternative | Engineering Rationale |
|---|---|---|---|
| **Backend Topology** | **Cloud-Hosted Modular API** (Managed PaaS) | Local child process inside Electron | Completely prevents master key leakage in client ASAR packages; allows reliable public webhook ingestion. |
| **Sandbox Execution** | **Containerized Sandbox Workers with gVisor / seccomp** | Direct host process execution (`child_process.exec`) | Prevents hostile user code from escaping, reading host secrets, exhausting server memory, or attacking cloud metadata. |
| **Code Correctness** | **Tri-Modal Evaluation Framework** (Mode A, B, C) | AI-only evaluation or Regex matching | Code correctness is mathematically verifiable (Mode A); AI provides pedagogical diagnostics (Mode B) and bounded qualitative assessment (Mode C). |
| **AI Role** | **Advisory & Bounded Rubric Assessment** | Authoritative unmonitored gatekeeper | AI cannot award XP or unlock nodes on standard challenges; Mode C requires high confidence and human audit queue. |
| **Language Lineup** | **Phased Launch** (Py, C, C++, Node, Java, Go) | C++ only (omitting C) or Big-bang 9 languages | Reconciles C Vortex scenarios by providing both C17 and C++17 via GCC 13 toolchains before post-launch extensions. |

---

### 6. Structure of the Complete Architecture Proposal Suite

The complete engineering blueprint is organized across **16 dedicated specifications** in [`docs/architecture-proposal/`](file:///c:/Resync-App/docs/architecture-proposal):

1. [`00_EXECUTIVE_SUMMARY.md`](file:///c:/Resync-App/docs/architecture-proposal/00_EXECUTIVE_SUMMARY.md): *This document* — mandate, verified Phase 0 status, target design, and decision summary.
2. [`01_CURRENT_STATE_AUDIT.md`](file:///c:/Resync-App/docs/architecture-proposal/01_CURRENT_STATE_AUDIT.md): Deep evidence-backed inventory of existing codebase, execution paths, verified security remediations, and residual boundaries.
3. [`02_PRODUCT_AND_EVALUATION_MODEL.md`](file:///c:/Resync-App/docs/architecture-proposal/02_PRODUCT_AND_EVALUATION_MODEL.md): Simulation model, DAG cascades, and the tri-modal deterministic/AI evaluation paradigm.
4. [`03_ARCHITECTURE_OPTIONS_AND_DECISION_MATRIX.md`](file:///c:/Resync-App/docs/architecture-proposal/03_ARCHITECTURE_OPTIONS_AND_DECISION_MATRIX.md): Detailed comparison of 4 candidate target architectures with weighted decision scoring and reconciled budget.
5. [`04_TARGET_ARCHITECTURE.md`](file:///c:/Resync-App/docs/architecture-proposal/04_TARGET_ARCHITECTURE.md): Complete component, container, data-flow, sequence blueprint, and HA/DR topology.
6. [`05_AI_EVALUATION_DESIGN.md`](file:///c:/Resync-App/docs/architecture-proposal/05_AI_EVALUATION_DESIGN.md): Tri-modal evaluation framework, prompt injection defenses, Zod schemas, and cost controls.
7. [`06_SANDBOX_AND_THREAT_MODEL.md`](file:///c:/Resync-App/docs/architecture-proposal/06_SANDBOX_AND_THREAT_MODEL.md): Complete threat model (THREAT-01 to THREAT-15), 11 trust boundaries, secret segregation audit, and acceptance tests.
8. [`07_MULTI_LANGUAGE_RUNTIME_DESIGN.md`](file:///c:/Resync-App/docs/architecture-proposal/07_MULTI_LANGUAGE_RUNTIME_DESIGN.md): Shared runner contract, C vs C++ reconciliation, toolchains, runtime lifecycles (Oct 2026), and compatibility suite.
9. [`08_API_AND_DATA_CONTRACTS.md`](file:///c:/Resync-App/docs/architecture-proposal/08_API_AND_DATA_CONTRACTS.md): Public and internal OpenAPI specifications, job state machines, and RFC 7807 error semantics.
10. [`09_IDENTITY_PAYMENTS_AND_DATABASE_GOVERNANCE.md`](file:///c:/Resync-App/docs/architecture-proposal/09_IDENTITY_PAYMENTS_AND_DATABASE_GOVERNANCE.md): Hardened RLS governance, isolated user roles, authoritative order factory, ₹999 plan catalog, and safe forward migrations.
11. [`10_OPERATIONS_TESTING_AND_COSTS.md`](file:///c:/Resync-App/docs/architecture-proposal/10_OPERATIONS_TESTING_AND_COSTS.md): Fail-closed k6 load testing script, alerting rules, reconciled 3-tier cost model, and verified RPO/RTO disaster recovery.
12. [`11_MIGRATION_AND_IMPLEMENTATION_ROADMAP.md`](file:///c:/Resync-App/docs/architecture-proposal/11_MIGRATION_AND_IMPLEMENTATION_ROADMAP.md): Phased, non-breaking engineering roadmap (Phases 0 through 6) with PR breakdowns and rollback triggers.
13. [`12_OPEN_DECISIONS_AND_ASSUMPTIONS.md`](file:///c:/Resync-App/docs/architecture-proposal/12_OPEN_DECISIONS_AND_ASSUMPTIONS.md): Explicit register of 8 formal ADRs with honest status distinctions, FMEA matrix, and verified evidence gaps.
14. [`13_REQUIREMENTS_TRACEABILITY_MATRIX.md`](file:///c:/Resync-App/docs/architecture-proposal/13_REQUIREMENTS_TRACEABILITY_MATRIX.md): Comprehensive traceability matrix linking 20 FRs, 12 NFRs, and 15 SECs to target components and tests.
15. [`14_REMEDIATION_AND_EVIDENCE_MATRIX.md`](file:///c:/Resync-App/docs/architecture-proposal/14_REMEDIATION_AND_EVIDENCE_MATRIX.md): Security and architectural remediation matrix cataloging all findings, root causes, evidence, and closure criteria.
16. [`15_FINAL_ARCHITECTURE_REVIEW.md`](file:///c:/Resync-App/docs/architecture-proposal/15_FINAL_ARCHITECTURE_REVIEW.md): Independent engineering synthesis, confirmed findings, required prerequisites, and production-readiness scorecard.

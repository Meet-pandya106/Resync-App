# RE-SYNC — PHASED MIGRATION & IMPLEMENTATION ROADMAP
## Document 11: Staged Engineering Roadmap, PR Sequencing, Rollout Gates & Risk Governance

**Document ID:** `DOC-RESYNC-ARCH-11`  
**Classification:** Strategic Engineering Implementation Plan  
**Authors:** Principal Software Architect, Release Engineering Specialist, DevSecOps Engineer  
**Date:** October 14, 2026  
**Status:** Architecture Proposal & Execution Roadmap  
**Target Repository:** `c:\Resync-App`  

---

### 1. Phased Migration Strategy & Philosophy

To protect the current working state of Re-Sync and eliminate the risk of destabilizing big-bang rewrites, the migration is organized into **seven sequential, non-breaking phases**:

```mermaid
flowchart LR
    P0["Phase 0<br/>Immediate Local Security Hotfixes<br/>[✅ COMPLETED & VERIFIED]"]
    P1["Phase 1<br/>Cloud API & DB Migrations<br/>(Week 1)"]
    P2["Phase 2<br/>Multi-Language Sandbox Pool<br/>(Weeks 2-3)"]
    P3["Phase 3<br/>Deterministic Evaluator & Tests<br/>(Week 4)"]
    P4["Phase 4<br/>OpenRouter AI Integration<br/>(Week 5)"]
    P5["Phase 5<br/>Client HUD & Monaco Wiring<br/>(Week 6)"]
    P6["Phase 6<br/>Packaging, Code Signing & Launch<br/>(Week 7)"]

    P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6
```

#### Core Migration Invariants:
1. **Preserve Current State:** Application must remain functional and testable at every single git commit.
2. **Zero In-Tree Secrets:** No cloud service keys or payment secrets may ever be committed to git or bundled in the desktop installer.
3. **Continuous Regression Testing:** All existing regression tests (`test/security.test.js`) must pass 100% across all phases before any code is merged to `main`.
4. **Isolated Feature Branching:** All work must proceed through structured PR sequences on isolated feature branches.
5. **Forward-Only Database Migrations:** Zero destructive down-migrations (`DROP TABLE CASCADE`); all schema alterations follow the **Forward-Only Migration Standard** with pre-migration logical snapshots.

---

### 2. Git Branching & Release Strategy

```
  main ──────────●────────────────────────●───────────────────────● (Production Releases)
                 │                        ▲                       ▲
  develop ───────┼────────●────────●──────┼──────●─────────●──────┤ (Integration Trunk)
                 │        ▲        ▲      │      ▲         ▲      │
  feat/phase1 ───┴──●──●──┘        │      │      │         │      │ (Cloud API & Migrations)
  feat/phase2 ─────────────────────┴──●───┘      │         │      │ (Judge0 Sandbox Pool)
  feat/phase3 ───────────────────────────────────┴──●──●───┘      │ (Deterministic Tests)
```

- `main`: Production-ready release branch. Strictly protected; requires passing CI, 100% test pass, and manual approval.
- `develop`: Nightly integration branch where completed feature PRs are integrated.
- `feat/phase-{N}-{name}`: Ephemeral feature branches created from `develop` and merged via squash-and-merge.
- `hotfix/{issue}`: Emergency patches branching from `main` and cherry-picked into `develop`.

---

### 3. Detailed Phase Specifications & PR Breakdown

#### Phase 0: Immediate Security Remediation & Gating Hotfixes
- **Status:** **✅ COMPLETED & VERIFIED IN REPOSITORY**
- **Primary Objective:** Seal confirmed security gaps in the current local codebase without altering overall architecture.
- **Completed Deliverables:**
  1. Mounted `requireAuth` on `POST /api/client/verify-payment` and bound `user_id = req.user.id` ([`src/server.js:344`](file:///c:/Resync-App/src/server.js#L344)).
  2. Mounted `requireAuth` and rate limiter on `POST /api/client/ai-diagnose` using OpenRouter GPT-4o-mini gateway.
  3. Hardened `src/payment.html` to pass `Authorization: Bearer <token>` in verify fetch.
  4. Added startup clearance verification check in `src/js/scenario.js` to redirect unauthenticated/unentitled users loading `scenario.html?id=c` to `payment.html`.
  5. Wired `src/profile.html` "Delete Account" button to execute `DELETE /api/client/account` with Bearer JWT before clearing `localStorage`.
  6. Created `supabase/migrations/20261014000000_core_schema.sql` tracking declarative DDL and RLS policies for `profiles`, `entitlements`, `submissions`, `payment_events`.
  7. Hardened Discord RPC in `main.js` and `src/js/discord/discord.js` with `ipcMain.on("discord-update")`.
- **Verification Evidence:** `npm test` runs **33 passing tests in 0.548s** with 0 failures (`test/security.test.js`).

---

#### Phase 1: Authoritative Cloud API & Database Migrations
- **Status:** **READY FOR EXECUTION**
- **Primary Objective:** Decouple the Express backend from the Electron desktop bundle, host it on managed cloud infrastructure (Render / Railway / Fly.io), and establish automated Supabase schema synchronization.
- **Structured PR Breakdown:**
  - **PR-1.1 (Cloud Backend Containerization):** Add production `Dockerfile` and `render.yaml` / `fly.toml` for the Express backend. Refactor port binding to accept `process.env.PORT`.
  - **PR-1.2 (Database Schema Sync):** Apply `supabase/migrations/20261014000000_core_schema.sql` via Supabase CLI; verify all RLS policies against unauthenticated access.
  - **PR-1.3 (Desktop Client Decoupling):** Update `src/js/api-client.js` to target cloud domain `https://api.resync.app` in production mode. Gate `child_process.fork()` in `main.js` to run only when `process.env.NODE_ENV === 'development'`.
  - **PR-1.4 (Public Webhook Registration):** Register `https://api.resync.app/api/client/webhook` on Razorpay Dashboard and test signature handling.
- **Rollback Procedure:** If cloud API is unreachable, client config flag `FALLBACK_TO_LOCAL=true` allows reverting to local subprocess server while debugging.
- **Exit Gate:** Automated ASAR scan verifies zero database service-role keys in packaged desktop client; public Razorpay webhooks process captured events.
- **Estimated Effort:** **3 – 5 Days** (Hosting cost: ~$15/month).

---

#### Phase 2: Multi-Language Sandbox Worker Engine
- **Status:** **PENDING PHASE 1 COMPLETION**
- **Primary Objective:** Provision an isolated container execution pool supporting Python 3.12, Node.js 20, Java 21, C17 (`gcc`), and C++17 (`g++`) (with Go 1.22 staged in Phase 2.5).
- **Structured PR Breakdown:**
  - **PR-2.1 (Judge0 / Worker Infrastructure):** Deploy self-hosted Judge0 CE instance via Docker Compose on dedicated Ubuntu VPS (Hetzner / Fly.io).
  - **PR-2.2 (Worker Client Adapter):** Implement Common Language Runner client in Express API (`services/execution/judge0-adapter.js`).
  - **PR-2.3 (Sandbox Security Harness):** Configure container limits: `CPU=1.0`, `RAM=256MB`, `PIDs=64`, `--net=none`, `timeout=5s`.
  - **PR-2.4 (Penetration Test Suite):** Add automated test scripts in `test/security/sandbox-exploit.test.js` validating fork-bomb, OOM, and SSRF containment.
- **Rollback Procedure:** Config switch `EXECUTION_ENGINE=local_heuristic` allows temporarily reverting to client-side checking if worker nodes experience downtime.
- **Exit Gate:** Hostile submissions fail safely in <10ms; zero network egress confirmed; all 5 runtime base images validated.
- **Estimated Effort:** **1 – 2 Weeks** (Worker compute: ~$15–$28/month).

---

#### Phase 3: Deterministic Test Evaluator & Challenge Schema V2
- **Status:** **PENDING PHASE 2 COMPLETION**
- **Primary Objective:** Replace brittle regex heuristics in `src/js/scenario-data.js` with structured, authoritative behavioral test suites.
- **Structured PR Breakdown:**
  - **PR-3.1 (Challenge Definition Repository):** Create `challenges/{id}.json` tracking function contracts, visible test vectors, and hidden benchmark suites.
  - **PR-3.2 (Test Runner Harness):** Implement stdin/stdout behavioral test harnesses for each language.
  - **PR-3.3 (Content Migration):** Migrate existing 12 scenarios (Python Nexus & C Vortex) to the new deterministic behavioral suite.
  - **PR-3.4 (Exploit Rate Engine):** Implement mathematical exploit rate reduction formula ($E = E_0 \cdot (1 - \frac{P}{T}) + C$) based on passed test percentages.
- **Rollback Procedure:** Legacy challenge schema fallback parser ensures backwards compatibility for existing user progress.
- **Exit Gate:** Canonical alternative implementations pass 100%; dummy regex bypass code is rejected 100%.
- **Estimated Effort:** **1 – 2 Weeks**.

---

#### Phase 4: OpenRouter AI Advisory Service Integration
- **Status:** **PENDING PHASE 3 COMPLETION**
- **Primary Objective:** Integrate OpenRouter multi-model gateway to deliver pedagogical error diagnostics, logic debugging, and Socratic hints.
- **Structured PR Breakdown:**
  - **PR-4.1 (AI Gateway Module):** Implement OpenRouter client in cloud API (`services/ai/openrouter-client.js`) using OpenRouter API key.
  - **PR-4.2 (Zod Schema & Prompt Hardening):** Implement `AIDiagnosticResponseSchema` and author prompt templates with strict XML CDATA sanitization.
  - **PR-4.3 (Semantic Cache Layer):** Implement Redis caching keyed on `SHA256(challenge_id + code + error_diff)` with 24-hour TTL.
  - **PR-4.4 (Circuit Breaker & Fallback):** Add circuit breaker to gracefully degrade to raw compiler logs if AI response latency exceeds 3.0s.
- **Rollback Procedure:** Flag `ENABLE_AI_ADVICE=false` turns off AI integration instantly without affecting deterministic code evaluation.
- **Exit Gate:** Prompt injections cannot alter test outcomes; AI diagnostics return valid structured JSON within 1.5s; semantic cache reduces AI spend by >35%.
- **Estimated Effort:** **1 Week** (Inference cost: ~$0.0003 per run).

---

#### Phase 5: Client HUD & Monaco Code Editor Wiring
- **Status:** **PENDING PHASE 4 COMPLETION**
- **Primary Objective:** Upgrade the Electron desktop client to display real-time compilation telemetry, Monaco code editor, and cybernetic AI assistance HUD.
- **Structured PR Breakdown:**
  - **PR-5.1 (Monaco Editor Integration):** Embed Monaco Editor inside `src/scenario.html` with theme customizer and syntax highlighters.
  - **PR-5.2 (Submission HUD & Audio Sync):** Connect "RUN SUITE" button to `POST /api/v1/submissions` with live streaming execution telemetry.
  - **PR-5.3 (AI Cybernetic HUD):** Wire the "OPERATOR ASSIST" HUD panel to render structured diagnostic cards, root-cause tags, and hints.
  - **PR-5.4 (Discord RPC Polish):** Synchronize active scenario and exploit percentage with Discord rich presence.
- **Rollback Procedure:** Fallback to standard textarea editor if Monaco fails to mount on low-spec hardware.
- **Exit Gate:** End-to-end user flow operates smoothly with sub-second visual feedback on desktop client.
- **Estimated Effort:** **1 – 2 Weeks**.

---

#### Phase 6: Production Hardening, Code Signing & Controlled Rollout
- **Status:** **FINAL RELEASE STAGE**
- **Primary Objective:** Prepare the desktop installer for commercial release and public distribution.
- **Structured PR Breakdown:**
  - **PR-6.1 (Authenticode Signing):** Configure code signing in `build/sign.js` with commercial OV/EV certificate or document SmartScreen instructions.
  - **PR-6.2 (Auto-Update Engine):** Integrate `electron-updater` with GitHub Releases provider for automated in-app delta updates.
  - **PR-6.3 (End-to-End Penetration Test):** Execute full-scope penetration test against cloud API, webhooks, and worker nodes.
  - **PR-6.4 (Private Beta Rollout):** Release beta installer to 50 test operators; monitor error rates and infrastructure metrics.
- **Rollback Procedure:** `electron-updater` supports automated rollback to previous release tag if client crashes on launch.
- **Exit Gate:** Installer installs cleanly; auto-updater detects and applies patches; all 6 launch gates pass.
- **Estimated Effort:** **1 Week**.

---

### 4. Measurable Quality & Security Gates Before Public Launch

| Gate ID | Gate Category | Mandatory Exit Criteria | Verification Artifact |
|---|---|---|---|
| **GATE-01** | **Sandbox Isolation** | Zero network egress confirmed; fork bombs and OOM bombs terminated in <10ms; zero secrets accessible in container. | Automated Sandbox Penetration Report |
| **GATE-02** | **Evaluation Parity** | 100% of canonical alternative implementations pass across all 5 languages; regex dummy code is 100% rejected. | Multi-Language Test Matrix Run |
| **GATE-03** | **Commercial Integrity** | Razorpay test & live webhooks verified; HMAC verification enforced; unauthenticated verify blocked; 30-day expiry verified. | Payment Integration Test Run |
| **GATE-04** | **AI Safety & Bounding** | Zero write authority over progression; prompt injections cannot pass tests; schema validation 100% enforced; spend ceiling active. | AI Safety Audit Log |
| **GATE-05** | **Data Governance** | Supabase database reproducible via `supabase db push`; RLS active on all tables; GDPR account erasure purges all records. | Migration DDL & RLS Test Log |
| **GATE-06** | **Installer Trust** | Windows installer signed with valid Authenticode certificate; zero SmartScreen warnings; ASAR contains zero secrets. | Verified Release Binary Scan |

---

### 5. Critical Path & Dependency Roadmap

```
Week 1 (Phase 1):
  [PR-1.1 Cloud Docker] ──► [PR-1.2 DB Migrations] ──► [PR-1.3 Client Decouple] ──► [PR-1.4 Webhook Sync]
                                                                                           │
Week 2–3 (Phase 2):                                                                       ▼
  [PR-2.1 Worker Infra] ──► [PR-2.2 Runner Adapter] ──► [PR-2.3 Security Caps] ──► [PR-2.4 Pen Test]
                                                                                           │
Week 4 (Phase 3):                                                                         ▼
  [PR-3.1 Challenge Defs] ──► [PR-3.2 Test Harnesses] ──► [PR-3.3 Content Migration] ──► [PR-3.4 Exploit Calc]
                                                                                           │
Week 5 (Phase 4):                                                                         ▼
  [PR-4.1 AI Client] ──► [PR-4.2 Zod & Prompts] ──► [PR-4.3 Semantic Cache] ──► [PR-4.4 Circuit Breaker]
                                                                                           │
Week 6 (Phase 5):                                                                         ▼
  [PR-5.1 Monaco UI] ──► [PR-5.2 Submission HUD] ──► [PR-5.3 AI Assist HUD] ──► [PR-5.4 Discord RPC]
                                                                                           │
Week 7 (Phase 6):                                                                         ▼
  [PR-6.1 Code Sign] ──► [PR-6.2 Auto-Updater] ──► [PR-6.3 Pen Test Audit] ──► [PR-6.4 PUBLIC LAUNCH]
```

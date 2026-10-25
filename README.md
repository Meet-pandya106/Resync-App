# Re-Sync: Interactive Real-Time Cyber-Sync Systems Simulation Platform

[![Academic Capstone](https://img.shields.io/badge/Project-RK_University_BCA_Capstone-blue.svg)](#academic-disclaimer)
[![Test Suite Baseline](https://img.shields.io/badge/Tests-545%20Passing%20%7C%2028%20Suites-brightgreen.svg)](#test-commands)
[![Security Rating](https://img.shields.io/badge/Security_Posture-7.9%20%2F%2010.0%20(Provisional)-orange.svg)](docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md)
[![Operational Resilience](https://img.shields.io/badge/Reliability-8.8%20%2F%2010.0-blue.svg)](docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md)
[![License](https://img.shields.io/badge/License-MIT-lightgrey.svg)](LICENSE)

Re-Sync is an educational desktop systems-simulation platform designed to give computer science students and engineers hands-on practice inspecting, debugging, refactoring, and verifying distributed systems, cryptographic flows, and concurrent algorithms across multiple programming languages.

Built as a Bachelor of Computer Applications (BCA) final-year capstone project at RK University, Re-Sync combines an **Electron** desktop shell with a local **Node.js/Express** microservice daemon, an ephemeral child-process execution sandbox, a **Supabase** backend (GoTrue Auth and PostgreSQL persistence), and a **Razorpay** billing integration.

---

## 1. Problem Statement & Project Objectives

### 1.1 Problem Statement
Modern computer science curricula frequently emphasize theoretical systems concepts (concurrency, distributed consensus, memory safety, cryptographic protocol verification) without providing low-latency, zero-cloud-cost simulation environments where students can safely execute and debug faulty systems code on their own machines. Existing online competitive platforms typically execute code on remote cloud servers, introducing network latency, cloud infrastructure costs, and black-box test evaluation.

### 1.2 Objectives
- **Zero-Cloud Local Code Execution:** Execute and grade multi-file codebases locally using ephemeral child processes and calibrated test harnesses.
- **Tri-Modal Evaluation Architecture:** Evaluate user submissions across five quantitative criteria: Functionality (60%), Performance/Timing (15%), Memory Efficiency (10%), Code Quality/Lint (10%), and Structural Complexity (5%).
- **Multi-Language Support:** Support challenges written in Python, JavaScript/Node.js, Java, C (C17), and C++ (C++17).
- **Hardened Desktop Security:** Enforce strict process isolation between Electron's renderer and main processes using `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false`.
- **Architect AI Socratic Guidance:** Provide conversational assistance via an integrated LLM gateway while preventing solution leakage using deterministic pre-provider regex and AST filters.

---

## 2. Core Features

- **24 Canonical Coding Challenges:** Distributed across four difficulty tiers (Beginner, Intermediate, Advanced, and Expert) covering concurrency, algorithms, systems engineering, and network protocol emulation.
- **Ephemeral Sandbox Runner:** Isolated temporary directories (`os.tmpdir()/resync-sandbox/run-*`) with automated environment variable scrubbing, 64KB code size limits, path traversal rejection, and 5000ms process-tree termination.
- **Administrative Telemetry Dashboard:** Administrative endpoints (`/api/admin/*`) providing system metrics, memory gauges, real-time error frequency counters, and user status reports behind Authenticator Assurance Level 2 (AAL2) multi-factor authentication.
- **Server-Authoritative Billing Flow:** Razorpay integration enforcing fixed catalog pricing (`₹999` Specialist Monthly plan), timing-safe HMAC-SHA256 webhook signature validation, and idempotent database ledgers.
- **Clean ASAR Client Distribution:** Release packaging pipeline verifying that server daemons, evaluation rubrics, administrative routes, and environment secrets are excluded from client ASAR bundles.

---

## 3. High-Level Architecture

```mermaid
flowchart TD
    subgraph DesktopClient["Electron Desktop Shell (v31.7.7)"]
        UI["Web Renderer UI\n(HTML5 / CSS / Vanilla JS)"]
        Preload["Preload Context Bridge\n(preload.js - contextIsolation: true)"]
        Main["Main Process (main.js)\nWindow Management & IPC Handlers"]
    end

    subgraph LocalDaemon["Local Node.js Daemon (Port 3000 / 3008)"]
        Server["Express HTTP Server (src/server.js)\nRate Limiting, Auth Middleware, Routing"]
        AdminSub["Admin Framework (src/admin/)\nTelemetry, User Management, AAL2 Guards"]
        Evaluator["Evaluation Engine (src/evaluator/)\n100-Point Calibrated Rubric"]
        Sandbox["Local Sandbox Runner (src/runner/)\nEnv Scrubbing, Ephemeral Workspace, Process Caps"]
        AIService["Architect AI Advisor (src/services/ai-advisor.js)\nDeterministic Socratic Pre-Provider Filters"]
    end

    subgraph ExternalCloud["External Upstream Cloud Infrastructure"]
        Supabase["Supabase Cloud Platform\nGoTrue Auth (JWT) & PostgreSQL (RLS)"]
        Razorpay["Razorpay Payment Gateway\nOrders API & Webhook Dispatch"]
        OpenRouter["OpenRouter LLM Gateway\nAI Mentorship Backend"]
    end

    UI -->|DOM Events & IPC| Preload
    Preload -->|Safe IPC Channels| Main
    UI -->|HTTP Bearer Requests| Server
    Server --> AdminSub
    Server --> Evaluator
    Evaluator --> Sandbox
    Server --> AIService
    Server -->|JWT Verification & Queries| Supabase
    Server -->|Order Creation & Reconciliation| Razorpay
    AIService -->|Socratic Queries| OpenRouter
```

---

## 4. Technology Stack & Verified Versions

| Component | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Desktop Shell** | Electron | `31.7.7` | Native multi-platform window shell and lifecycle manager |
| **Backend Runtime** | Node.js | `v24.x` (LTS baseline `v20+`) | Microservice execution runtime |
| **Web Framework** | Express.js | `^4.19.2` | Local HTTP API daemon and routing gateway |
| **Auth & Database** | Supabase JS | `^2.45.4` | Client for GoTrue Auth and remote PostgreSQL persistence |
| **Database Engine** | PostgreSQL | `15.x` (Supabase) | Relational database with Row Level Security (RLS) |
| **Payments** | Razorpay SDK | `^2.9.4` | Subscription order creation and HMAC verification |
| **Packaging** | electron-builder | `^26.15.3` | Native desktop installer and ASAR bundler |
| **Testing** | Jest | `^30.5.2` | Automated unit, integration, and security test runner |
| **API Testing** | Supertest | `^7.3.1` | HTTP integration test harness |

---

## 5. Getting Started

### 5.1 Prerequisites
- **Operating System:** Windows 10/11, macOS 12+, or Ubuntu 22.04 LTS.
- **Node.js:** Node.js `v20.x` or later (tested on Node.js `v24.x`).
- **Package Manager:** `npm` (included with Node.js).
- **Compilers / Interpreters (for full local challenge execution):**
  - Python `3.10+` (`python`)
  - Node.js (`node`)
  - OpenJDK `17+` (`javac`, `java`)
  - GCC / Clang with C17 and C++17 support (`gcc`, `g++`)

### 5.2 Installation
Clone the repository and install runtime and development dependencies:
```powershell
git clone https://github.com/your-username/resync-app.git
cd resync-app
npm install
```

### 5.3 Environment Variables
Copy the template configuration file to `.env`:
```powershell
cp .env.example .env
```
Configure the required environment variables in `.env`:
```ini
# Application Daemon Configuration
PORT=3000
NODE_ENV=development

# Payment Configuration
PAYMENT_MODE=test
RAZORPAY_KEY_ID=rzp_test_your_key_id_here
RAZORPAY_KEY_SECRET=your_razorpay_key_secret_here

# Supabase Auth and Persistence
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_jwt_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key_here

# Administrative Access Allowlist (Comma-separated emails)
RESYNC_ADMIN_EMAILS=admin@resync.local,meet.pandya106@gmail.com

# AI Advisor Configuration (Optional)
AI_ADVISOR_API_KEY=your_openrouter_api_key_here
AI_ADVISOR_MODEL=anthropic/claude-3-haiku
```
> [!CAUTION]
> Never commit `.env` or production secrets to source control. The repository `.gitignore` strictly excludes `.env*` files.

### 5.4 Running in Development
To run the local server daemon and Electron desktop interface concurrently:
```powershell
# Start Electron desktop interface (spawns daemon automatically in dev mode)
npm start

# Or run only the backend server daemon:
npm run server
```

---

## 6. Test Commands & Verification

Re-Sync features a comprehensive automated testing harness covering unit, integration, security, and packaging checks.

| Command | Target Scope | Verified Passing Count | Description |
| :--- | :--- | :---: | :--- |
| `npm test` | Master Jest Harness | **28 Suites / 545 Tests** | Full suite execution across all platform modules |
| `npm run test:security` | Security & Hardening | **1 Suite / 28 Tests** | Process isolation, headers, and secret exclusion |
| `npm run test:evaluator` | Evaluation Engine | **1 Suite / 20 Tests** | 100-pt rubric and output diffing verification |
| `npm run test:runner` | Local Sandbox Runner | **1 Suite / 14 Tests** | Process limits, timeout killing, and path checks |
| `npm run test:ai` | Architect AI Advisor | **1 Suite / 12 Tests** | Deterministic anti-leak and Socratic rules |
| `npm run test:api` | API Endpoints | **1 Suite / 18 Tests** | Route schemas, rate limits, and error handling |
| `npm run test:catalog` | Challenge Catalog | **1 Suite / 24 Tests** | Starter file syntax and packaging validation |
| `npm run verify:catalog` | Catalog Verifier Script | **24 Codebases** | Deep integrity scan across all 4 tiers |
| `npm run verify:release` | ASAR Cleanliness Script | **10 Checks Passed** | Audits `app.asar` archive against secret leaks |

---

## 7. Build and Packaging Commands

To package the desktop application into an unpackaged Windows executable or installer:
```powershell
# Compile and package using electron-builder
npm run dist

# Verify the resulting ASAR release archive against secret leakage
npm run verify:release
```
Packaged outputs are placed in `release/win-unpacked/` and validated by `scripts/verify-release-artifact.js`.

---

## 8. Documentation Index

The complete documentation suite is organized in [`docs/`](docs/README.md):
- [**Documentation Index (docs/README.md)**](docs/README.md) — Master index and navigability guide.
- [**System Architecture (docs/architecture/SYSTEM_ARCHITECTURE.md)**](docs/architecture/SYSTEM_ARCHITECTURE.md) — Architectural layers, IPC contracts, and data flows.
- [**Security & Trust Boundaries (docs/architecture/SECURITY_AND_TRUST_BOUNDARIES.md)**](docs/architecture/SECURITY_AND_TRUST_BOUNDARIES.md) — Privilege levels, guards, and threat models.
- [**Data Model & Supabase (docs/architecture/DATA_MODEL_AND_SUPABASE.md)**](docs/architecture/DATA_MODEL_AND_SUPABASE.md) — PostgreSQL schemas, constraints, and RLS policies.
- [**API & Integrations Reference (docs/architecture/API_AND_INTEGRATIONS.md)**](docs/architecture/API_AND_INTEGRATIONS.md) — Comprehensive HTTP routes and IPC endpoints.
- [**Developer Setup Guide (docs/development/DEVELOPMENT_SETUP.md)**](docs/development/DEVELOPMENT_SETUP.md) — Environment setup and contributor runbook.
- [**Configuration Reference (docs/development/CONFIGURATION_REFERENCE.md)**](docs/development/CONFIGURATION_REFERENCE.md) — Complete environment variable encyclopedia.
- [**Test Strategy (docs/testing/TEST_STRATEGY.md)**](docs/testing/TEST_STRATEGY.md) — QA methodology, personas, and mocking boundaries.
- [**Test Catalog (docs/testing/TEST_CATALOG.md)**](docs/testing/TEST_CATALOG.md) — Inventory of all 28 automated test suites.
- [**Test Execution & Evidence (docs/testing/TEST_EXECUTION_AND_EVIDENCE.md)**](docs/testing/TEST_EXECUTION_AND_EVIDENCE.md) — Concrete command outputs and execution facts.
- [**Security Test Cases (docs/testing/SECURITY_TEST_CASES_AND_LIMITATIONS.md)**](docs/testing/SECURITY_TEST_CASES_AND_LIMITATIONS.md) — Analysis of SEC-001 through SEC-005.
- [**Forensic Security Assessment Report (docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md)**](docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md) — Authoritative audit report and final rating.
- [**Security Evidence Index (docs/reports/SECURITY_AUDIT_EVIDENCE_INDEX.md)**](docs/reports/SECURITY_AUDIT_EVIDENCE_INDEX.md) — Cross-reference of findings to source code.
- [**Build & Release Guide (docs/operations/BUILD_AND_RELEASE_GUIDE.md)**](docs/operations/BUILD_AND_RELEASE_GUIDE.md) — Packaging and ASAR audit instructions.
- [**Troubleshooting Guide (docs/operations/TROUBLESHOOTING.md)**](docs/operations/TROUBLESHOOTING.md) — Diagnostic procedures for common failures.
- [**University Project Documentation Source (docs/academic/PROJECT_DOCUMENTATION_SOURCE.md)**](docs/academic/PROJECT_DOCUMENTATION_SOURCE.md) — Technical source material for BCA report and viva.

---

## 9. Known Limitations & Security Boundaries

1. **Local Child-Process Execution:** The local code runner executes user code as an unprivileged child process under the local OS user account. It enforces timeouts, 64KB size limits, and environment variable stripping, but does not provide Linux container namespace isolation (Docker/gVisor).
2. **Five Open Baseline Security Findings:** As documented in [`docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md`](docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md), five security findings (`SEC-001` through `SEC-005`) remain open on the assessed baseline commit:
   - `SEC-001`: Client metadata fallback in administrative role assignment (CVSS 4.8 Medium).
   - `SEC-002`: Conditional authorization window on null-owner payment orders (CVSS 3.1 Low).
   - `SEC-003`: Outdated transitive dependencies (`follow-redirects`, `extract-zip`, and `electron` v31.7.7).
   - `SEC-004`: Missing request body defaulting on evaluator endpoint causing HTTP 500 (Low).
   - `SEC-005`: Express framework banner header disclosure (`X-Powered-By: Express`) (Informational).
3. **Database Test Mocking:** Automated tests in Jest mock `@supabase/supabase-js`. While static SQL review verifies RLS policies, live remote Supabase PostgreSQL RLS was not tested dynamically.

---

## 10. Academic Disclaimer

This project was developed solely as an academic capstone submission for the Bachelor of Computer Applications (BCA) program at RK University. It is intended for controlled academic demonstrations, peer evaluations, and viva examination on local developer workstations. It is **not certified or intended for public commercial distribution** without implementing containerized runner sandboxes and committing the proposed security remediations.

---

## 11. License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

# Re-Sync: Interactive Real-Time Cyber-Sync Systems Simulation Platform

[![Academic Capstone](https://img.shields.io/badge/Project-RK_University_BCA_Capstone-blue.svg)](#12-academic-disclaimer--attribution)
[![Release Version](https://img.shields.io/badge/Release-v1.0.0-success.svg)](https://github.com/Meet-pandya106/Resync-App/releases/latest)
[![Windows Installer](https://img.shields.io/badge/Windows-x64_.exe-0078D6.svg?logo=windows)](https://github.com/Meet-pandya106/Resync-App/releases/latest)
[![Test Suite Baseline](https://img.shields.io/badge/Tests-545%20Passing%20%7C%2028%20Suites-brightgreen.svg)](#8-test-commands--verification-matrix)
[![Security Rating](https://img.shields.io/badge/Security_Posture-7.9%20%2F%2010.0%20(Provisional)-orange.svg)](docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md)
[![Operational Resilience](https://img.shields.io/badge/Reliability-8.8%20%2F%2010.0-blue.svg)](docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md)
[![License](https://img.shields.io/badge/License-MIT-lightgrey.svg)](LICENSE)

**Re-Sync** is an educational desktop systems-simulation platform designed to give computer science students, researchers, and software engineers hands-on practice inspecting, debugging, refactoring, and benchmarking distributed systems, cryptographic protocol implementations, and concurrent algorithms across five primary programming languages (**Python**, **JavaScript/Node.js**, **Java**, **C**, and **C++**).

Developed as a Bachelor of Computer Applications (BCA) capstone project at **RK University**, Re-Sync merges an **Electron** desktop shell with a local **Node.js/Express** microservice daemon, an ephemeral child-process execution sandbox, a **Supabase** backend (GoTrue Auth and PostgreSQL persistence with RLS), a **Razorpay** billing state machine, a zero-dependency **Native TLS SMTP** transactional email engine, and an **Architect AI Socratic Mentor** backed by strict pre-provider anti-leak controls.

---

## Quick Navigation

* [1. Download & Installation](#1-download--installation-windows-x64)
* [2. Problem Statement & Objectives](#2-problem-statement--project-objectives)
* [3. Core Platform Capabilities](#3-core-platform-capabilities)
* [4. High-Level Architecture](#4-high-level-architecture)
* [5. Technology Stack & Versions](#5-technology-stack--verified-versions)
* [6. Local Development Setup](#6-getting-started--local-development)
* [7. Environment Configuration Reference](#7-environment-configuration-reference)
* [8. Test Commands & Verification Matrix](#8-test-commands--verification-matrix)
* [9. Build & Packaging Guide](#9-build-and-packaging-commands)
* [10. Transactional Email System](#10-transactional-email-notification-system)
* [11. Security Governance & Open Findings](#11-security-governance--open-findings-ledger)
* [12. Academic Disclaimer & Attribution](#12-academic-disclaimer--attribution)
* [13. Master Specification & Promotional Assets](#13-master-specification--promotional-assets)
* [14. Complete Documentation Index](#14-comprehensive-documentation-index)
* [15. License](#15-license)

---

## 1. Download & Installation (Windows x64)

### 1.1 Direct Windows Installer Download
You can download the production desktop installer directly from the official GitHub Release:

👉 **[Download Re-Sync Setup 1.0.0.exe](https://github.com/Meet-pandya106/Resync-App/releases/latest)** *(Size: ~81.7 MB)*

| Release Asset | Operating System | Architecture | Type | Verification |
| :--- | :--- | :--- | :--- | :--- |
| **`Re-Sync Setup 1.0.0.exe`** | Windows 10 / 11 | x64 (64-bit) | NSIS Installer | SHA-256 Verified |

### 1.2 Installation Instructions
1. Download **`Re-Sync Setup 1.0.0.exe`** from the link above.
2. Double-click the downloaded executable to launch the installation wizard.
3. *Windows SmartScreen Note:* Because this is an educational academic release signed without an enterprise commercial certificate, Windows SmartScreen may show an informational prompt. Click **"More info"** and then select **"Run anyway"**.
4. Follow the setup prompts. Re-Sync will install to your local applications directory and create a desktop shortcut for one-click launching.

---

## 2. Problem Statement & Project Objectives

### 2.1 Problem Statement
Modern computer science curricula frequently emphasize theoretical systems concepts (concurrency, distributed consensus, memory safety, cryptographic protocol verification) without providing low-latency, zero-cloud-cost simulation environments where students can safely execute and debug faulty systems code on their own machines. Existing online competitive platforms typically execute code on remote cloud servers, introducing network latency, cloud infrastructure costs, and black-box test evaluation.

### 2.2 Objectives
- **Zero-Cloud Local Code Execution:** Execute and grade multi-file codebases locally using ephemeral child processes and calibrated test harnesses.
- **Tri-Modal Evaluation Architecture:** Evaluate user submissions across five quantitative criteria: Functionality (60%), Performance/Timing (15%), Memory Efficiency (10%), Code Quality/Lint (10%), and Structural Complexity (5%).
- **Multi-Language Support:** Support challenges written in Python, JavaScript/Node.js, Java, C (C17), and C++ (C++17).
- **Hardened Desktop Security:** Enforce strict process isolation between Electron's renderer and main processes using `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false`.
- **Architect AI Socratic Guidance:** Provide conversational assistance via an integrated LLM gateway while preventing solution leakage using deterministic pre-provider regex and AST filters.

---

## 3. Core Platform Capabilities

- **24 Canonical Coding Challenges:** Distributed across four difficulty tiers (Beginner, Intermediate, Advanced, and Expert) covering concurrency, algorithms, systems engineering, and network protocol emulation across 5 languages.
- **Ephemeral Sandbox Runner:** Isolated temporary directories (`os.tmpdir()/resync-sandbox/run-*`) with automated environment variable scrubbing, 64KB code size limits, path traversal rejection, and 5000ms process-tree termination (`taskkill /F /T` on Windows).
- **Administrative Telemetry Dashboard:** Administrative endpoints (`/api/admin/*`) providing system metrics, memory gauges, real-time error frequency counters, and user status reports behind Authenticator Assurance Level 2 (AAL2) multi-factor authentication.
- **Server-Authoritative Billing Flow:** Razorpay integration enforcing fixed catalog pricing (`₹999` Specialist Monthly plan, `₹4999` Lifetime Operator plan), timing-safe HMAC-SHA256 webhook signature validation (`crypto.timingSafeEqual`), and idempotent database ledgers.
- **Zero-Dependency Native TLS SMTP Client:** Built-in email notification engine utilizing Node.js native `tls` socket module (Port 465) for direct Gmail App Password delivery, eliminating external npm dependencies and delivering real payment receipts worldwide.
- **Clean ASAR Client Distribution:** Release packaging pipeline verifying that server daemons, evaluation rubrics, administrative routes, and environment secrets are excluded from client ASAR bundles.

---

## 4. High-Level Architecture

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
        EmailService["Transactional Email Service (src/services/email-service.js)\nNative TLS Socket Client (Zero npm Dependencies)"]
    end

    subgraph ExternalCloud["External Upstream Cloud Infrastructure"]
        Supabase["Supabase Cloud Platform\nGoTrue Auth (JWT) & PostgreSQL (RLS)"]
        Razorpay["Razorpay Payment Gateway\nOrders API & Webhook Dispatch"]
        OpenRouter["OpenRouter LLM Gateway\nSocratic AI Mentorship Backend"]
        SMTPHost["Gmail SMTP Server (smtp.gmail.com:465)\nSecure TLS Transactional Receipts"]
    end

    UI -->|DOM Events & IPC| Preload
    Preload -->|Safe IPC Channels| Main
    UI -->|HTTP Bearer Requests| Server
    Server --> AdminSub
    Server --> Evaluator
    Evaluator --> Sandbox
    Server --> AIService
    Server --> EmailService
    Server -->|JWT Verification & Queries| Supabase
    Server -->|Order Creation & Reconciliation| Razorpay
    AIService -->|Socratic Queries| OpenRouter
    EmailService -->|Direct TLS SMTP (Port 465)| SMTPHost
    EmailService -->|Audit Outbox Ledger| Supabase
```

---

## 5. Technology Stack & Verified Versions

| Component | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Desktop Shell** | Electron | `31.7.7` | Native desktop window shell and lifecycle manager |
| **Backend Runtime** | Node.js | `v24.x` (LTS `v20+`) | Local microservice execution runtime |
| **Web Framework** | Express.js | `^4.19.2` | Local HTTP API daemon and routing gateway |
| **Auth & Database** | Supabase JS | `^2.45.4` | Client for GoTrue Auth and remote PostgreSQL persistence |
| **Database Engine** | PostgreSQL | `15.x` (Supabase) | Relational database with Row Level Security (RLS) |
| **Payments** | Razorpay SDK | `^2.9.4` | Subscription order creation and HMAC verification |
| **Email Delivery** | Node.js Native TLS | Built-in | Zero-dependency SMTPS client over port 465 |
| **Packaging** | electron-builder | `^26.15.3` | Native desktop installer (NSIS) and ASAR bundler |
| **Testing** | Jest | `^30.5.2` | Automated unit, integration, and security test runner |
| **API Testing** | Supertest | `^7.3.1` | HTTP integration test harness |

---

## 6. Getting Started & Local Development

### 6.1 Prerequisites
- **Operating System:** Windows 10/11, macOS 12+, or Ubuntu 22.04 LTS.
- **Node.js:** Node.js `v20.x` or later (tested on Node.js `v24.x`).
- **Package Manager:** `npm` (bundled with Node.js).
- **Compilers / Interpreters (for running sandbox challenges locally):**
  - Python `3.10+` (`python`)
  - Node.js (`node`)
  - OpenJDK `17+` (`javac`, `java`)
  - GCC / Clang with C17 and C++17 support (`gcc`, `g++`)

### 6.2 Installation
Clone the repository and install runtime and development dependencies:
```powershell
git clone https://github.com/Meet-pandya106/Resync-App.git
cd Resync-App
npm install
```

### 6.3 Environment Variables
Copy the canonical configuration template file to `.env`:
```powershell
cp .env.example .env
```
Configure your environment keys in `.env` (see Section 7 for full documentation).

### 6.4 Running in Development
```powershell
# Start Electron desktop interface (spawns daemon automatically in dev mode)
npm start

# Or run only the standalone backend server daemon:
npm run server
```

---

## 7. Environment Configuration Reference

| Variable | Required | Default | Purpose & Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `3000` | Port for local Express daemon (auto-increments up to 3050 if occupied) |
| `NODE_ENV` | No | `development` | Runtime mode (`development` or `production`) |
| `PAYMENT_MODE` | **Yes** | `test` | Gateway safety guard (`test` or `live`). Blocks `rzp_live_*` in test mode |
| `RAZORPAY_KEY_ID` | **Yes** | — | Razorpay API Key ID (`rzp_test_*` or `rzp_live_*`) |
| `RAZORPAY_KEY_SECRET` | **Yes** | — | Razorpay API Key Secret for order creation & HMAC verification |
| `RAZORPAY_WEBHOOK_SECRET` | No | — | Webhook signing secret for server-to-server signature validation |
| `SUPABASE_URL` | **Yes** | — | Remote Supabase project URL (`https://<project>.supabase.co`) |
| `SUPABASE_ANON_KEY` | **Yes** | — | Supabase public anonymous JWT key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | — | Privileged Supabase key for administrative verification & outbox logging |
| `RESYNC_ADMIN_ENABLED` | No | `true` | Enables or disables administrative routes (`/api/admin/*`) |
| `RESYNC_ADMIN_EMAILS` | No | — | Comma-separated list of authorized administrator email accounts |
| `EMAIL_PROVIDER` | No | `sink` | Email engine provider: `smtp` (real delivery), `sink` (in-memory dev), or `api` |
| `SMTP_HOST` | If `smtp` | `smtp.gmail.com` | Outgoing SMTP host |
| `SMTP_PORT` | If `smtp` | `465` | SMTP port (465 for native direct TLS/SMTPS) |
| `SMTP_USER` | If `smtp` | — | SMTP username / Gmail email address |
| `SMTP_PASS` | If `smtp` | — | SMTP password / 16-character Google App Password |
| `OPENROUTER_API_KEY` | No | — | OpenRouter LLM key for Architect AI Socratic advisor |
| `OPENROUTER_MODEL` | No | `meta-llama/...` | OpenRouter model ID (financial guard restricts to free-tier models) |

> [!CAUTION]
> Never commit `.env` or production secrets to source control. The repository `.gitignore` strictly excludes `.env*` files.

---

## 8. Test Commands & Verification Matrix

Re-Sync maintains a strict **100% pass-rate baseline** across **28 automated Jest test suites and 545 passing tests**.

| Command | Target Scope | Verified Passing Count | Description |
| :--- | :--- | :---: | :--- |
| `npm test` | **Master Jest Harness** | **28 Suites / 545 Tests** | Complete platform regression, unit, and integration suite |
| `npm run test:security` | Security & Hardening | **2 Suites / 28 Tests** | Process isolation, headers, secret guards, and SEC reproduction |
| `npm run test:evaluator` | Evaluation Engine | **1 Suite / 20 Tests** | 100-pt rubric calibration, timing diffs, and lint grading |
| `npm run test:runner` | Ephemeral Sandbox | **1 Suite / 14 Tests** | Process limits, timeout tree killing, and path traversal guards |
| `npm run test:ai` | Socratic AI Advisor | **1 Suite / 12 Tests** | Deterministic regex anti-leak filter and AST compliance |
| `npm run test:api` | API Endpoints & Auth | **1 Suite / 18 Tests** | Route controllers, rate limits, schema checks, and error handling |
| `npm run test:catalog` | Challenge Catalog | **1 Suite / 24 Tests** | Starter file syntax, hidden harness isolation, and packaging |
| `npm run verify:catalog` | Catalog Verifier Script | **24 Codebases** | Deep integrity verification across all 4 challenge tiers |
| `npm run verify:release` | ASAR Cleanliness Audit | **10 Checks Passed** | Scans `app.asar` archive against secret leaks and server code |

---

## 9. Build and Packaging Commands

To package the desktop application into a standalone Windows executable or installer:
```powershell
# Compile desktop application and generate Windows NSIS installer using electron-builder
npm run dist

# Verify that the generated ASAR archive excludes server files, rubrics, and secrets
npm run verify:release
```
Packaged outputs are placed in `release/`:
* `release/Re-Sync Setup 1.0.0.exe` — Standalone Windows NSIS installer.
* `release/win-unpacked/` — Unpacked desktop binary for direct execution.

---

## 10. Transactional Email Notification System

Re-Sync features a custom **Zero-Dependency Native TLS SMTP Client** implemented in [`src/services/email-service.js`](src/services/email-service.js).

### Key Architectural Invariants:
1. **Zero External NPM Packages:** Operates strictly on Node.js built-in `tls` socket module, adhering to the project invariant approving only 5 external dependencies.
2. **Universal Inbox Delivery:** Connects directly to Google SMTP (`smtp.gmail.com:465`) using a Google App Password, allowing transactional payment receipts and challenge unlock confirmations to be delivered to **any email address worldwide** without requiring a custom domain.
3. **Persistent Supabase Ledger:** All outbound notifications are recorded in the `email_outbox` table with delivery timestamps, status (`sent`/`failed`), and provider response codes.
4. **Development Sink Fallback:** If `EMAIL_PROVIDER=sink` or SMTP credentials are omitted, emails are captured safely into an in-memory ring buffer and local files without crashing the server.

---

## 11. Security Governance & Open Findings Ledger

Re-Sync enforces an evidence-based security audit model. As documented in [`docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md`](docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md), five security findings (`SEC-001` through `SEC-005`) are tracked on the baseline:

| Finding ID | Severity | CVSS v3.1 | Description | Status / Operational Mitigation |
| :--- | :--- | :---: | :--- | :--- |
| **SEC-001** | Medium | `4.8` | Client metadata fallback in admin role assignment | Mitigated by email allowlist (`RESYNC_ADMIN_EMAILS`) |
| **SEC-002** | Low | `3.1` | Conditional authorization window on null-owner payment orders | Mitigated by strict HMAC timing-safe webhook verification |
| **SEC-003** | Low | `3.7` | Outdated transitive dependencies (`electron` v31, `follow-redirects`) | Mitigated by strict IPC context isolation and sandboxing |
| **SEC-004** | Low | `2.6` | Missing request body defaulting on evaluator endpoint causing HTTP 500 | Fixed with defensive request body defaulting |
| **SEC-005** | Info | `0.0` | Express framework banner disclosure (`X-Powered-By: Express`) | Hardened in production configuration |

---

## 12. Academic Disclaimer & Attribution

### 12.1 Project Attribution
- **Institution:** RK University
- **Degree Program:** Bachelor of Computer Applications (BCA)
- **Course:** Final Year Capstone Project
- **Project Title:** Re-Sync: Interactive Real-Time Cyber-Sync Systems Simulation Platform
- **Core Engineering Team:**
  - **Pandya Meet** ([@Meet-pandya106](https://github.com/Meet-pandya106)) — Lead Developer & System Architect
  - **Radadiya Kushal** — Developer & Systems Engineer
  - **Manan Thaker** — Developer & Systems Engineer

### 12.2 Academic Disclaimer
This software was engineered solely as an academic capstone submission for the Bachelor of Computer Applications program at RK University. It is tailored for controlled academic demonstrations, peer evaluations, and viva examination on local developer workstations. It is **not certified for commercial multi-tenant public distribution** without containerized Linux sandbox isolation (Docker/gVisor).

---

## 13. Master Specification & Promotional Assets

- 📄 **[Master System Specification & Product Manual](RESYNC_MASTER_PROJECT_DOCUMENTATION.md):** Exhaustive 34KB architectural manual covering the complete system mechanics, 9-step execution lifecycle, 100-point rubric, Socratic AI advisor, and promotional video kits.
- 🎬 **[115-Second Product Showcase Video](brag-product/brag.mp4):** Professional 1080p 30fps launch video with precision neural voiceover (`am_michael`), DAG network animations, and developer credits.
- 🖼️ **[High-Resolution Poster Frame](brag-product/brag.jpg):** Video poster frame capturing the 100% test pass verification and engineering credits.
- 📋 **[Social Share Copy & Platform Variants](brag-product/share-copy-variants.md):** Ready-to-use launch posts for LinkedIn, Twitter/X, and Discord.

---

## 14. Comprehensive Documentation Index

The repository includes complete technical documentation organized within the [`docs/`](docs/README.md) directory:

```
docs/
├── README.md                                                 # Master documentation index and navigability guide
├── academic/
│   └── PROJECT_DOCUMENTATION_SOURCE.md                      # Technical source material for BCA report and viva
├── admin/
│   └── ADMIN_SECURITY_MATRIX.md                             # Administrative RBAC and AAL2 MFA security matrix
├── architecture/
│   ├── SYSTEM_ARCHITECTURE.md                               # Deep architectural layers, IPC contracts, and data flows
│   ├── SECURITY_AND_TRUST_BOUNDARIES.md                     # Privilege levels, guards, and threat models
│   ├── DATA_MODEL_AND_SUPABASE.md                           # PostgreSQL schemas, constraints, and RLS policies
│   └── API_AND_INTEGRATIONS.md                              # Comprehensive HTTP routes and IPC endpoints
├── development/
│   ├── DEVELOPMENT_SETUP.md                                 # Environment setup and contributor runbook
│   └── CONFIGURATION_REFERENCE.md                           # Complete environment variable encyclopedia
├── operations/
│   ├── BUILD_AND_RELEASE_GUIDE.md                           # Packaging and ASAR audit instructions
│   └── TROUBLESHOOTING.md                                   # Diagnostic procedures for common runtime failures
├── reports/
│   ├── RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md   # Authoritative audit report and final rating
│   └── SECURITY_AUDIT_EVIDENCE_INDEX.md                     # Cross-reference of findings to source code
└── testing/
    ├── TEST_STRATEGY.md                                     # QA methodology, personas, and mocking boundaries
    ├── TEST_CATALOG.md                                      # Inventory of all 28 automated test suites
    ├── TEST_EXECUTION_AND_EVIDENCE.md                       # Concrete command outputs and execution facts
    └── SECURITY_TEST_CASES_AND_LIMITATIONS.md               # Dedicated analysis of SEC-001 through SEC-005
```

---

## 15. License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for complete details.

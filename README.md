# Re-Sync // Real-Time Distributed Systems Coding Simulation & Fault Debugger

[![CI Pipeline](https://github.com/Meet-pandya106/Resync-App/actions/workflows/ci.yml/badge.svg)](https://github.com/Meet-pandya106/Resync-App/actions/workflows/ci.yml)
[![Automated Tests](https://img.shields.io/badge/tests-61%2F61%20passing-8bff9a?style=flat&logo=jest)](test/)
[![Architecture Verification](https://img.shields.io/badge/arch--verify-119%2F119%20rules-28f0d8?style=flat)](scripts/verify-architecture-consistency.js)
[![Node Runtime](https://img.shields.io/badge/node-%3E%3D20.0.0-f4d900?style=flat&logo=node.js)](package.json)
[![Electron Desktop](https://img.shields.io/badge/electron-31.0.0-47848F?style=flat&logo=electron)](main.js)
[![License](https://img.shields.io/badge/license-Academic%20%2F%20Research-ff2e6c?style=flat)](LICENSE)

**Re-Sync** is a high-fidelity desktop coding simulation and distributed systems debugging platform. Built as an Electron desktop runtime backed by a hardened Express microservice, Supabase identity/database layer, multi-language sandboxed execution engine, zero-recurring-cost AI diagnostic advisor, and Razorpay commercial checkout, Re-Sync trains operators to diagnose complex failures across interconnected Directed Acyclic Graph (DAG) state machines.

---

## Table of Contents

- [1. Architectural Overview](#1-architectural-overview)
  - [1.1 Multi-Process Topography](#11-multi-process-topography)
  - [1.2 Design Tenets](#12-design-tenets)
- [2. Core Subsystems Deep Dive](#2-core-subsystems-deep-dive)
  - [2.1 Multi-Process IPC & Dynamic Port Discovery](#21-multi-process-ipc--dynamic-port-discovery)
  - [2.2 Multi-Language Sandbox Execution Engine](#22-multi-language-sandbox-execution-engine)
  - [2.3 Tri-Modal Evaluation Framework](#23-tri-modal-evaluation-framework)
  - [2.4 Real-Time DAG Dependency Propagation](#24-real-time-dag-dependency-propagation)
  - [2.5 Zero-Recurring-Cost AI Socratic Advisor](#25-zero-recurring-cost-ai-socratic-advisor)
  - [2.6 Diagnostics Dock & UI Workspace Architecture](#26-diagnostics-dock--ui-workspace-architecture)
  - [2.7 Cryptographic Payment Verification & Entitlements](#27-cryptographic-payment-verification--entitlements)
  - [2.8 Database Governance & Append-Only Audit Ledger](#28-database-governance--append-only-audit-ledger)
- [3. REST API Specification](#3-rest-api-specification)
- [4. Technology Stack Matrix](#4-technology-stack-matrix)
- [5. Installation & Setup](#5-installation--setup)
  - [5.1 Prerequisites](#51-prerequisites)
  - [5.2 Compiler Toolchain Dependencies](#52-compiler-toolchain-dependencies)
- [6. Environment Variables](#6-environment-variables)
- [7. Running in Development](#7-running-in-development)
  - [7.1 Running the Desktop Application](#71-running-the-desktop-application)
  - [7.2 Standalone Backend Microservice](#72-standalone-backend-microservice)
  - [7.3 Executing Automated Test Suites](#73-executing-automated-test-suites)
  - [7.4 Packaging the Windows Installer](#74-packaging-the-windows-installer)
- [8. Security Architecture & Threat Model](#8-security-architecture--threat-model)
- [9. Repository Topography](#9-repository-topography)
- [10. License & Governance](#10-license--governance)

---

## 1. Architectural Overview

### 1.1 Multi-Process Topography

Re-Sync isolates untrusted client rendering, system orchestration, sandboxed user code execution, and external database communications across distinct trust boundaries:

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        RE-SYNC DESKTOP RUNTIME                         │
│                                                                        │
│  ┌───────────────────────────────┐     IPC     ┌────────────────────┐  │
│  │   ELECTRON RENDERER PROCESS   │◄───────────►│   ELECTRON MAIN    │  │
│  │  - Chromium Sandbox           │ contextBridge│     PROCESS        │  │
│  │  - Cyberpunk Terminal UI      │ (preload.js)│  - App Lifecycle   │  │
│  │  - DAG Canvas & Editor        │             │  - Single Instance │  │
│  │  - Diagnostics Dock           │             │  - Process Monitor │  │
│  └───────────────┬───────────────┘             └─────────┬──────────┘  │
│                  │ HTTP (Dynamic Port)                   │ Spawn &     │
│                  ▼                                       ▼ Supervise   │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │               LOCAL HARDENED NODE.JS/EXPRESS SERVER              │  │
│  │                      (Dynamic Port Discovery)                    │  │
│  │  ┌────────────────────────┐  ┌────────────────────────────────┐  │  │
│  │  │ REST Routing & Auth MW │  │ Multi-Language Sandbox Runner  │  │  │
│  │  │ - Rate Limiters        │  │ - Python 3, JS, C, C++, Java,  │  │  │
│  │  │ - HMAC Verification    │  │   C# Language Adapters         │  │  │
│  │  │ - Port Discovery Beacon│  │ - Subprocess Isolation & Caps  │  │  │
│  │  └───────────┬────────────┘  └────────────────┬───────────────┘  │  │
│  │              │                                │                  │  │
│  │              ▼                                ▼                  │  │
│  │  ┌────────────────────────┐  ┌────────────────────────────────┐  │  │
│  │  │ Zero-Cost AI Advisor   │  │ Behavioral Evaluation Engine   │  │  │
│  │  │ - Gemini 2.5 / Groq /  │  │ - Harness Code Generators      │  │  │
│  │  │   Ollama Fallbacks     │  │ - Hidden Invariants Registry   │  │  │
│  │  │ - Socratic Guidance    │  │ - Exploit Rate Matrix          │  │  │
│  │  └───────────┬────────────┘  └────────────────────────────────┘  │  │
│  └──────────────┼───────────────────────────────────────────────────┘  │
└─────────────────┼──────────────────────────────────────────────────────┘
                  │ HTTPS (TLS 1.3)
      ┌───────────┴───────────┐
      ▼                       ▼
┌───────────────────┐   ┌──────────────────────┐
│  SUPABASE CLOUD   │   │   RAZORPAY GATEWAY   │
│ - Identity / Auth │   │ - Order Creation     │
│ - PostgreSQL DB   │   │ - Cryptographic HMAC │
│ - RLS Policies    │   │ - Server Webhooks    │
│ - Audit Ledger    │   │                      │
└───────────────────┘   └──────────────────────┘
```

### 1.2 Design Tenets

1. **Deterministic Behavioral Evaluation:** Code is validated through executable test harnesses against strict runtime contracts, replacing fragile heuristic regex matching.
2. **Zero Recurring Infrastructure Cost:** All server, identity, execution, and AI capabilities function entirely within perpetual free-tier ceilings without mandatory subscription overhead.
3. **Decoupled Process Lifecycle:** The renderer process never executes unmanaged shell commands; all user code compiles and runs within sandboxed child processes supervised by the Express microservice.
4. **Cryptographic Defense-in-Depth:** Commercial purchases are cryptographically authenticated via HMAC-SHA256 signatures with constant-time equality checks and recorded to an append-only PostgreSQL ledger.
5. **Fail-Closed Entitlements:** Elevated clearance tiers (`SPECIALIST` vs `GUEST`) are validated server-side on each submission and scenario transition.

---

## 2. Core Subsystems Deep Dive

### 2.1 Multi-Process IPC & Dynamic Port Discovery

In production desktop environments, hardcoded ports (e.g., `:3000`) invite race conditions and port-collision failures. Re-Sync implements an automated dynamic port discovery mechanism:

- **Port Allocation (`main.js`):** On startup, the Electron main process iterates from port `3000` through `3050`, probing local TCP availability. Once an unbound port is confirmed, it spawns `src/server.js` with `PORT=<dynamic_port>`.
- **Health Polling & Supervision:** The main process initiates exponential backoff health checks against `http://127.0.0.1:<port>/health`. Upon receiving HTTP 200, the main browser window loads. If the backend process crashes, Electron automatically attempts an orderly restart.
- **Client Discovery (`preload.js` & `api-client.js`):** The renderer requests the active port over an IPC context bridge (`window.ResyncIPC.getServerPort()`). If running in a standard browser context, `api-client.js` sweeps local candidate ports using the lightweight `/api/client/discovery` handshake.
- **Single Instance Enforcement:** `app.requestSingleInstanceLock()` prevents secondary instances from corrupting database sessions or spawning competing servers.

### 2.2 Multi-Language Sandbox Execution Engine

Untrusted code submitted by operators is executed inside isolated ephemeral workspaces orchestrated by [`src/runner/local-sandbox.js`](file:///c:/Resync-App/src/runner/local-sandbox.js):

- **Workspace Isolation:** Submissions are written into randomized, uniquely named scratch directories (`os.tmpdir()/resync-sandbox-<uuid>/`). Directories are scrubbed immediately upon execution completion or timeout.
- **Resource Constraints:**
  - **Wall-Clock Execution Timeout:** Strict 1,500ms execution cap (`SIGKILL` on breach).
  - **Compilation Timeout:** 3,000ms compiler cap for compiled languages (C, C++, Java, C#).
  - **Buffer Caps:** `maxBuffer: 512 * 1024` (512 KB) prevents stdout memory exhaustion attacks.
  - **Environment Sanitization:** System secrets and parent process environment variables are purged from the child process environment.
- **Language Adapter Matrix:**
  1. **Python 3 (`python-adapter.js`):** Sandboxed subprocess running `python -u` with buffered standard streams.
  2. **JavaScript / Node.js (`javascript-adapter.js`):** Node.js runtime execution with isolated contexts.
  3. **C (`c-adapter.js`):** Compiled via `gcc -O2 -Wall` into native binaries with defensive execution wrappers.
  4. **C++ (`cpp-adapter.js`):** Compiled via `g++ -O2 -std=c++17` with full template and runtime checks.
  5. **Java (`java-adapter.js`):** Compiled via `javac` and executed via `java -XX:ActiveProcessorCount=1 -Xmx128m`.
  6. **C# (`csharp-adapter.js`):** Compiled via `csc` or `dotnet run` with memory and execution boundaries.

### 2.3 Tri-Modal Evaluation Framework

Code grading operates across three execution tiers based on runtime availability:

1. **Primary Mode (Server-Side Evaluation):** The frontend submits source code to `/api/client/submissions/evaluate`. The backend compiles the code with language-specific test harnesses generated by [`src/evaluator/harness-generator.js`](file:///c:/Resync-App/src/evaluator/harness-generator.js), runs hidden test cases from [`src/evaluator/challenge-registry.js`](file:///c:/Resync-App/src/evaluator/challenge-registry.js), and returns structured test assertions alongside an exploit risk index.
2. **Secondary Mode (Local Subprocess Sandbox):** If offline or disconnected from the server, the desktop shell executes the code locally using `src/runner/local-sandbox.js`.
3. **Tertiary Mode (Safe In-Memory Fallback):** For rapid unit testing or environments devoid of compilers, deterministic in-memory JS execution validates algorithmic behavior safely.

### 2.4 Real-Time DAG Dependency Propagation

Scenarios in Re-Sync are modeled as Directed Acyclic Graphs (DAGs) representing interconnected microservices or pipeline stages:

- **State Hierarchy:** Each node transitions between `LOCKED`, `READY`, `SYNCED`, `FAILED`, and `UNSYNC`.
- **Precondition Verification:** A node cannot transition to `READY` until all upstream ancestor nodes evaluate to `SYNCED`.
- **Cascade Resync Engine:** If an operator modifies an upstream node or introduces a behavioral regression, a recursive traversal identifies all downstream descendants. Any previously synchronized descendants are automatically flagged as `UNSYNC`, demanding downstream re-verification.

### 2.5 Zero-Recurring-Cost AI Socratic Advisor

[`src/services/ai-advisor.js`](file:///c:/Resync-App/src/services/ai-advisor.js) provides zero-cost Socratic diagnostic assistance to operators without leaking direct solutions:

- **Multi-Provider Fallback Cascade:**
  1. *Google Gemini 2.5 Flash:* Rapid inference with 1M token free tier.
  2. *Groq API (Llama 3.3 70B Versatile):* Sub-second speculative decoding free tier.
  3. *Local Ollama Instance:* Air-gapped offline inference via local LLM instances.
- **Strict Financial Guardrails:** API keys are restricted to models bearing explicit `:free` suffixes or zero-cost rate limits. Any attempt to query commercial billed endpoints is blocked at the gateway.
- **Prompt Sanitization:** User code is treated as untrusted text. Delimiters, control sequences, and potential prompt injection payloads are neutralised before ingestion.
- **Socratic Output Structure:** Responses are structured into four mandatory sections:
  - `Summary`: High-level synopsis of the broken invariant.
  - `Root Cause`: Technical explanation of why the contract failed.
  - `Security Risk`: Mapped CWE (Common Weakness Enumeration) threat assessment.
  - `Socratic Guidance`: Guiding hints encouraging deductive debugging without code disclosure.
- **Stale State Detection:** If an operator alters editor code after requesting guidance, the UI displays a warning banner (`[STALE: CODE MODIFIED SINCE LAST ANALYSIS]`).

### 2.6 Diagnostics Dock & UI Workspace Architecture

The workspace layout in [`src/scenario.html`](file:///c:/Resync-App/src/scenario.html) and [`src/js/scenario.js`](file:///c:/Resync-App/src/js/scenario.js) addresses screen real-estate constraints through a purpose-built **Diagnostics Dock**:

- **Collapsible Briefing (`#promptBlock`):** Operator instructions collapse from 140px down to 38px (`[−] COLLAPSE` / `[+] EXPAND`), reclaiming vertical space for the code editor.
- **Compact Vulnerability Scanner HUD (`#securityHud`):** Real-time exploit risk meter with a findings drawer that toggles (`[▾] HIDE` / `[▸] SHOW`) without obscuring editor gutters.
- **Dual-Column Dock Surface (`#dockSurface`):**
  - **Left Column (43%):** Validation Results (`#valPanel`) with independent vertical scrolling (`#valList`). Test assertions display as single-line cards with expandable drawers (`[DETAILS ▾]`) containing formatted Input, Expected, and Actual JSON blocks. The first failing test auto-expands by default.
  - **Right Column (57%):** AI Security & Code Advisor (`#aiDiagPanel`) with independent scrolling (`#aiDiagBody`), rendering formatted Socratic cards.
- **View Switcher Tabs:** Operators can select `[◫ SPLIT VIEW]`, `[✓ TEST RESULTS]`, or `[✦ AI ADVISOR]` based on monitor aspect ratios and focus requirements.
- **Guaranteed Action Footer:** `.editor-footer` maintains a fixed 56px height with `z-index: 10`, ensuring run/reset actions never overlap diagnostic readouts.

### 2.7 Cryptographic Payment Verification & Entitlements

The application supports commercial clearance upgrades (Specialist Tier: ₹999 / 99,900 paise) via Razorpay:

- **Server-Controlled Order Creation:** The client invokes `/api/client/orders/create`. The server strictly enforces the price server-side; client-supplied amounts or currency overrides are rejected.
- **Cryptographic Signature Verification:** Upon checkout completion, `/api/client/payments/verify` computes an HMAC-SHA256 digest:
  $$\text{Expected Signature} = \text{HMAC-SHA256}(\text{order\_id} + "|" + \text{payment\_id}, \text{RAZORPAY\_KEY\_SECRET})$$
  Verification uses `crypto.timingSafeEqual` to eliminate timing-attack vulnerabilities.
- **Server-to-Server Webhook Ingestion:** `/api/webhooks/razorpay` validates `x-razorpay-signature` headers over raw request buffers, guaranteeing idempotent processing of `payment.captured` events.

### 2.8 Database Governance & Append-Only Audit Ledger

Two database migrations govern the Supabase PostgreSQL layer:

1. **Core Schema (`20261014000000_core_schema.sql`):** Defines `profiles`, `purchases`, and `submissions` tables with Row Level Security (RLS) policies ensuring users can only read and write their own records.
2. **Security Hardening (`20261014010000_security_hardening.sql`):**
   - Implements an immutable `payment_audit_ledger` table.
   - Enforces an append-only trigger (`prevent_ledger_tampering()`) that rejects any `UPDATE` or `DELETE` queries on financial audit rows.
   - Restricts clearance elevation permissions exclusively to the service role.

---

## 3. REST API Specification

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | None | Process liveness & startup verification beacon |
| `GET` | `/api/client/discovery` | None | Ephemeral port discovery handshake for desktop renderers |
| `POST` | `/api/client/submissions/evaluate` | Optional | Evaluates source code against challenge test suites |
| `POST` | `/api/client/ai-diagnose` | Bearer JWT | Generates Socratic debugging guidance and threat analysis |
| `POST` | `/api/client/orders/create` | Bearer JWT | Initiates Razorpay order with server-enforced pricing |
| `POST` | `/api/client/payments/verify` | Bearer JWT | Verifies payment signatures and updates user clearance |
| `GET` | `/api/client/entitlement` | Bearer JWT | Returns validated clearance status (`GUEST` / `SPECIALIST`) |
| `POST` | `/api/webhooks/razorpay` | HMAC Header | Asynchronous webhook for Razorpay payment capture events |

---

## 4. Technology Stack Matrix

| Subsystem | Technology | Version | Architectural Role |
| :--- | :--- | :--- | :--- |
| **Desktop Shell** | Electron | `^31.0.0` | Native OS windowing, sandboxed IPC, background lifecycle |
| **Backend Framework** | Express / Node.js | `^5.2.1` | Local REST microservice, security headers, rate limiting |
| **Database & Auth** | Supabase JS Client | `^2.117.3` | Cloud PostgreSQL, JWT auth, and Row Level Security |
| **Commercial Gateway** | Razorpay Node SDK | `^2.9.8` | Order management and HMAC-SHA256 signature verification |
| **Test Framework** | Jest & Supertest | `^30.5.2` | Automated security, runner, evaluator, and API test suites |
| **Desktop Bundler** | Electron-Builder | `^26.15.3` | NSIS Windows installer and distribution packaging |
| **Rich Presence** | Discord-RPC | `^4.0.1` | Native operating status integration |

---

## 5. Installation & Setup

### 5.1 Prerequisites

- **Node.js:** `v20.x` LTS recommended (`>=18.0.0` supported)
- **npm:** `v9.0.0` or higher
- **Supabase Cloud Account:** (Free tier) Project URL, Anon Key, and Service Role Key
- **Razorpay Merchant Account:** (Test mode supported) Key ID and Key Secret

### 5.2 Step-by-Step Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Meet-pandya106/Resync-App.git
   cd Resync-App
   ```

2. **Install project dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Copy the `.env.example` template to `.env`:
   ```bash
   cp .env.example .env
   ```

### 5.3 Compiler Toolchain Dependencies

For full multi-language sandbox execution support, install optional language runtimes locally:

- **Python:** `python` (`3.8+`) available in `PATH`
- **C / C++:** `gcc` and `g++` (via MinGW-w64 on Windows or `build-essential` on Linux)
- **Java:** OpenJDK (`javac` / `java` 17+) available in `PATH`
- **C#:** `.NET SDK` (`dotnet`) or `csc` available in `PATH`

*Note: In the absence of native compilers, the built-in fallback evaluation engine continues to evaluate JavaScript and Python challenges seamlessly.*

---

## 6. Environment Variables

The table below documents every configurable environment variable required by the application and test suites:

| Variable | Description | Required | Scope |
| :--- | :--- | :---: | :--- |
| `RAZORPAY_KEY_ID` | Razorpay Key ID (`rzp_test_*` or `rzp_live_*`) for checkout authentication | Yes | Server & Client |
| `RAZORPAY_KEY_SECRET` | Secret key used to verify HMAC-SHA256 payment signatures | Yes | Server-only |
| `RAZORPAY_WEBHOOK_SECRET` | Secret configured on Razorpay Dashboard for webhook payload verification | Optional | Server-only |
| `SUPABASE_URL` | Cloud project URL (`https://<project-ref>.supabase.co`) | Yes | Server & Client |
| `SUPABASE_ANON_KEY` | Public Supabase anonymous client JWT for browser auth | Yes | Client Auth |
| `SUPABASE_SERVICE_ROLE_KEY` | High-privilege secret key to bypass RLS for server-side entitlement checks | Yes | Server-only |
| `CLIENT_ORIGIN` | Allowed client origin for CORS policies (defaults to `http://localhost:3000`) | Optional | Server-only |
| `OPENROUTER_API_KEY` | OpenRouter API Key for zero-cost AI Socratic advisor | Optional | Server-only |
| `OPENROUTER_MODEL` | Approved zero-cost model (`:free` suffix strictly enforced) | Optional | Server-only |
| `PORT` | Local default port for backend microservice (defaults to dynamic `3000`) | Optional | Server-only |
| `NODE_ENV` | Runtime environment (`development` or `production`) | Optional | Server-only |

### Configuration Template Snippet (`.env.example`)

```ini
# Network Configuration
PORT=3000
NODE_ENV=development

# Razorpay Merchant Credentials
RAZORPAY_KEY_ID=rzp_test_YOUR_KEY_ID_HERE
RAZORPAY_KEY_SECRET=YOUR_RAZORPAY_SECRET_HERE
RAZORPAY_WEBHOOK_SECRET=YOUR_RAZORPAY_WEBHOOK_SECRET_HERE

# Supabase Platform Credentials
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.YOUR_ANON_KEY_HERE
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY_HERE

# Client Application URL
CLIENT_ORIGIN=http://localhost:3000

# Zero-Cost Socratic AI Advisor (OpenRouter / Gemini / Groq)
OPENROUTER_API_KEY=YOUR_OPENROUTER_API_KEY_HERE
OPENROUTER_MODEL=meta-llama/llama-3.2-3b-instruct:free
```

> [!IMPORTANT]
> The `.env` file is excluded in `.gitignore` and must never be committed to source control.

---

## 7. Running in Development

### 7.1 Running the Desktop Application

To start Re-Sync in development mode:

```bash
# Start the full desktop application (automatically spawns background backend and Electron UI)
npm start
```
*Electron will automatically find an available port starting at 3000, spawn the local Express microservice, poll `/health` until responsive, and display the primary matrix window.*

### 7.2 Standalone Backend Microservice

To run or debug the backend API independently:

```bash
npm run server
```

### 7.3 Executing Automated Test Suites

The test suite validates sandbox boundaries, deterministic grading, AI guardrails, and cryptographic payment operations:

```bash
# Execute all 61 automated test cases across 5 test suites
npm test

# Run specific functional suites
npm run test:security     # 33 security, auth, RLS, and cryptographic tests
npm run test:evaluator    # 9 multi-language behavioral evaluation tests
npm run test:runner       # 8 sandbox process isolation & timeout tests
npm run test:ai           # 5 zero-cost AI model allowlist & degradation tests
npm run test:api          # 4 submissions evaluation API integration tests

# Run 119-rule architectural consistency and documentation verifier
npm run verify:docs
```

### 7.4 Packaging the Windows Installer

Generate an executable NSIS installer (`release/Re-Sync Setup 1.0.0.exe`):

```bash
npm run dist
```

---

## 8. Security Architecture & Threat Model

Re-Sync is engineered under rigorous application security standards:

| Identifier | Security Domain | Remediated Vulnerability & Implemented Defense |
| :--- | :--- | :--- |
| **SEC-VULN-001** | Configuration | **Fail-Fast Startup Invariant:** Server refuses initialization if required credentials or configuration keys are missing or malformed. |
| **SEC-VULN-002** | Cryptography | **Timing-Safe HMAC Verification:** Constant-time `crypto.timingSafeEqual` prevents timing side-channel attacks on payment signatures. |
| **SEC-VULN-003** | Authorization | **Server-Side Pricing & Clearance Enforcement:** Plan pricing (₹999) and clearance transitions are computed exclusively on the server, ignoring client overrides. |
| **SEC-VULN-004** | Sandbox Isolation | **Process Boundary & Timeout Enforcement:** Untrusted code runs in sandboxed child processes with memory caps, execution timeouts (1.5s), and environment sanitization. |
| **SEC-VULN-005** | Data Integrity | **Append-Only Financial Ledger:** PostgreSQL triggers block any `UPDATE` or `DELETE` queries on the `payment_audit_ledger` table. |

---

## 9. Repository Topography

```text
├── .github/
│   └── workflows/
│       ├── ci.yml                 # Automated testing and verification pipeline
│       └── release.yml            # Multi-platform Electron distribution workflow
├── build/
│   ├── icon.ico                   # Windows application icon
│   ├── icon.png                   # Linux / web application icon
│   └── sign.js                    # Windows NSIS code-signing hook stub
├── docs/
│   ├── architecture-proposal/     # 16 formal architecture proposal specifications
│   ├── project-intelligence/      # System status and implementation intelligence
│   └── ui/
│       └── scenario-workspace-redesign.md # Diagnostics Dock visual redesign specification
├── scripts/
│   └── verify-architecture-consistency.js # 119-rule architectural validation engine
├── src/
│   ├── evaluator/
│   │   ├── challenge-registry.js  # Server-side challenge assertions & hidden tests
│   │   ├── evaluation-engine.js   # Deterministic grading pipeline
│   │   └── harness-generator.js   # Multi-language test harness code synthesis
│   ├── js/
│   │   ├── api-client.js          # Dynamic port discovery bridge
│   │   ├── notify.js              # Floating HUD notification helper
│   │   ├── razorpay-config.js     # Client checkout configuration stub
│   │   ├── scenario-data.js       # Scenario DAG definitions and prompts
│   │   ├── scenario.js            # Workspace controller, DAG canvas & Diagnostics Dock
│   │   ├── supabase-auth.js       # Client identity and session management
│   │   └── discord/
│   │       └── discord.js         # Discord Rich Presence client integration
│   ├── runner/
│   │   ├── index.js               # Runner subsystem entrypoint
│   │   ├── local-sandbox.js       # Isolated process sandboxing with resource caps
│   │   ├── runner-contract.js     # Sandbox contracts and constraint schemas
│   │   └── adapters/              # Language-specific compilers and execution adapters
│   │       ├── c-adapter.js       # C runner (gcc)
│   │       ├── cpp-adapter.js     # C++ runner (g++)
│   │       ├── csharp-adapter.js  # C# runner (csc / dotnet)
│   │       ├── java-adapter.js    # Java runner (javac / java)
│   │       ├── javascript-adapter.js # Node.js sandboxed runner
│   │       ├── python-adapter.js  # Python 3 sandboxed runner
│   │       └── index.js           # Adapter factory and registry
│   ├── services/
│   │   └── ai-advisor.js          # Zero-cost Socratic AI diagnostic advisor
│   ├── server.js                  # Hardened Express REST microservice
│   ├── scenario.html              # Core workspace: DAG tree, editor, Diagnostics Dock
│   ├── index.html                 # Landing portal & interactive terminal
│   ├── menu.html                  # Scenario selector & clearance status matrix
│   ├── payment.html               # Razorpay checkout & cryptographic verification
│   ├── profile.html               # Operator statistics, history, and clearance telemetry
│   ├── leaderboard.html           # Global security score rankings
│   ├── login.html                 # Operator authentication portal
│   ├── init.html                  # First-run preflight environment inspector
│   ├── about.html                 # System lore and technical narrative
│   ├── community.html             # Operator network hub
│   ├── docs.html                  # In-app architecture and API documentation
│   ├── privacy.html               # Data privacy policy
│   ├── refund.html                # Commercial refund terms
│   └── terms.html                 # Service terms and operating conditions
├── supabase/
│   └── migrations/
│       ├── 20261014000000_core_schema.sql        # Tables, RLS policies, profiles
│       └── 20261014010000_security_hardening.sql  # Immutable audit ledger and triggers
├── test/
│   ├── ai-advisor.test.js         # AI Socratic advisor and model allowlist tests
│   ├── api-evaluate.test.js       # Submissions evaluation API integration tests
│   ├── evaluator.test.js          # Behavioral evaluation & exploit reduction tests
│   ├── runner.test.js             # Sandboxed execution isolation & timeout tests
│   └── security.test.js           # Cryptographic HMAC, RLS, and security audit tests
├── .env.example                   # Zero-budget environment variable template
├── .gitignore                     # Strict exclusion of secrets and build artifacts
├── .nvmrc                         # Node.js LTS version specification (v20)
├── AGENTS.md                      # Security audit policy and governance rules
├── CHANGELOG.md                   # Release history and architectural modifications
├── COMPREHENSIVE_SYSTEM_DOCUMENTATION.md # Detailed operational documentation
├── CONTRIBUTING.md                # Engineering standards and contribution guidelines
├── LICENSE                        # Academic and research evaluation license
├── main.js                        # Electron main process & backend supervisor
├── package.json                   # Dependencies, build scripts, and metadata
├── preload.js                     # Secure contextBridge IPC layer
├── PROJECT_STATE_HANDOFF.md       # Engineering state and operational ledger
├── SECURITY.md                    # Vulnerability reporting and security disclosures
└── SECURITY_AUDIT_REPORT.md       # Comprehensive security assessment report
```

---

## 10. License & Governance

This software is developed for academic research, advanced educational simulation, and security evaluation under the terms of the [Academic & Research Evaluation License](LICENSE). 

Copyright © 2026 Meet Pandya. All rights reserved.

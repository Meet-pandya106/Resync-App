# RE-SYNC: Master System Specification, Architecture Manual & Promotional Blueprint

**Platform Title:** Re-Sync: Interactive Real-Time Cyber-Sync Systems Simulation Platform  
**Academic Institution:** RK University — Faculty of Computer Applications  
**Academic Program:** Bachelor of Computer Applications (BCA) — Final Year Capstone Project  
**Authoritative Baseline Commit:** `a02c1f9a3d2a5ac737c230e39716cb866225a607`  
**Operational Status:** Active • 28 Automated Test Suites • 545 Tests Passing (100% Pass Rate)  
**Document Classification:** Master Product Manual, Technical Reference & Promotional Blueprint  

---

## Table of Contents
1. [Executive Summary & High-Concept Pitch](#1-executive-summary--high-concept-pitch)
2. [The Core Problem: Broken Systems Engineering Education](#2-the-core-problem-broken-systems-engineering-education)
3. [System Architecture & Boundary Topologies](#3-system-architecture--boundary-topologies)
4. [Polyglot Multi-File Sandbox & Execution Engine](#4-polyglot-multi-file-sandbox--execution-engine)
5. [The Calibrated 100-Point Rubric & Grading Engine](#5-the-calibrated-100-point-rubric--grading-engine)
6. [The 24-Challenge Canonical Catalog & Progression](#6-the-24-challenge-canonical-catalog--progression)
7. [Architect AI: Socratic Engineering Mentor & Anti-Leak Shield](#7-architect-ai-socratic-engineering-mentor--anti-leak-shield)
8. [Cloud Persistence, Identity & Monetization Engine](#8-cloud-persistence-identity--monetization-engine)
9. [Administrative Governance, Telemetry & AAL2 Security](#9-administrative-governance-telemetry--aal2-security)
10. [Master Quality Assurance & Test Verification Evidence](#10-master-quality-assurance--test-verification-evidence)
11. [User Interface & Cockpit Walkthrough](#11-user-interface--cockpit-walkthrough)
12. [Complete Promotional Video Production Kit](#12-complete-promotional-video-production-kit)

---

## 1. Executive Summary & High-Concept Pitch

### 1.1 What is Re-Sync?
**Re-Sync** is an educational desktop systems-simulation platform designed to give computer science students and systems engineers hands-on practice inspecting, debugging, refactoring, and verifying distributed systems, operating system primitives, cryptographic protocols, and concurrent algorithms across five programming languages: **Python, JavaScript, Java, C, and C++**.

Unlike traditional competitive coding platforms that evaluate single functions in isolated cloud runtimes, Re-Sync brings full multi-file cluster simulation directly to the user's workstation. It integrates an **Electron** desktop shell, an embedded **Express.js** local daemon, an ephemeral child-process execution sandbox, a **Supabase** backend (GoTrue Auth and PostgreSQL persistence), a commercial **Razorpay** payment flow, and an anti-leak Socratic AI diagnostic advisor.

### 1.2 The High-Concept Elevator Pitch
> *"Systems cannot be tested in isolation. Re-Sync replaces black-box coding puzzles with real-world multi-node cluster simulations, ephemeral local sandboxing, and real-time rubric grading across five programming languages—all running securely on your desktop with zero cloud latency."*

### 1.3 Key Technical Highlights
- **Zero-Cloud-Cost Local Simulation:** All compilation, process execution, and grading execute on the local workstation using isolated ephemeral child processes.
- **Polyglot Execution Engine:** Native support for Python 3.10+, Node.js, Java OpenJDK 17+, C17, and C++17.
- **Multi-Node Cluster DAGs:** Students debug distributed nodes (clients, brokers, workers, databases) structured as Directed Acyclic Graphs (DAGs) with live dependency validation.
- **Calibrated 100-Point Rubric:** Automated grading across Functionality (60%), Security (15%), Robustness (10%), Efficiency (10%), and Maintainability (5%).
- **Socratic AI Architect Advisor:** Real-time conversational debugging coach powered by LLMs, protected by a deterministic regex/structural anti-leak filter that prevents solution disclosure.
- **Production-Grade Security:** Hardened Electron boundary (`contextIsolation: true`, `sandbox: true`), Authenticator Assurance Level 2 (AAL2 TOTP) MFA guards, and timing-safe Razorpay billing verification.

---

## 2. The Core Problem: Broken Systems Engineering Education

### 2.1 The Educational Gap
Traditional computer science curricula teach operating systems, distributed consensus, memory management, and network protocols theoretically from textbooks. Practical coursework is severely bottlenecked:
1. **Infrastructure Expense:** Universities cannot afford to provision and maintain multi-tenant cloud Kubernetes clusters for hundreds of students to compile C/C++ or run distributed nodes.
2. **Black-Box Limitations of Web Judges:** Platforms like LeetCode and HackerRank evaluate isolated single functions (e.g., `twoSum(nums)`). They do not test socket communication, deadlock handling, race conditions, partial node failures, or multi-file project architectures.
3. **High Latency & Cloud Dependence:** Cloud code judges introduce queue latency (3–15 seconds per run), rate limits, and network dependence, interrupting developer flow and debugging iteration.
4. **The LLM Cheating Crisis:** Generative AI tools (ChatGPT, Claude) provide copy-paste solutions to traditional programming problems, bypassing student critical thinking and leaving students incapable of diagnosing low-level systems failures.

### 2.2 The Re-Sync Solution
Re-Sync solves this crisis through a local-first desktop simulator:
- **Local Ephemeral Workspaces:** Runs multi-file code in temporary directories cleaned up instantly after execution.
- **True Systems Challenges:** Students resolve distributed consensus bugs (Raft, Paxos), deadlock conditions in concurrent memory pools, socket buffer overflows, and cryptographic replay attacks.
- **Socratic Pedagogical Guardrails:** The built-in AI advisor acts as a strict engineering mentor, refusing to provide code solutions while offering progressive conceptual hints (Levels 1–4).

---

## 3. System Architecture & Boundary Topologies

### 3.1 Architecture Overview
Re-Sync implements a hybrid desktop-and-microservice architecture. Native desktop primitives and UI presentation are decoupled from code execution and cloud persistence.

```mermaid
flowchart TD
    subgraph ClientHost["User Workstation / Local Machine"]
        User(["Student / Systems Engineer"])
        
        subgraph DesktopApp["Re-Sync Desktop Environment"]
            ElectronShell["Electron Desktop Shell (main.js)\nWindow Lifecycle, IPC, Dynamic Port Finder"]
            PreloadBridge["Context Bridge (preload.js)\ncontextIsolation: true, sandbox: true"]
            RendererUI["Renderer UI (index.html, scenario.html, admin.html)\nVanilla JS, Monaco Editor, Tailwind CSS"]
            LocalDaemon["Local Express Daemon (src/server.js)\nPort 3000 / Dynamic Fallback 3001-3050"]
            LocalSandbox["Ephemeral Sandbox Runner (src/runner/)\nProcess Isolation, Env Scrubbing, Path Traversal Guard"]
        end
    end

    subgraph CloudServices["Upstream Cloud Infrastructure"]
        SupabaseAuth["Supabase GoTrue Auth\nStateless JWT Issuance, TOTP MFA"]
        SupabaseDB["Supabase PostgreSQL 15\nProfiles, Entitlements, Orders, RLS Policies"]
        RazorpayGateway["Razorpay Payment Gateway\nOrder Creation, Webhooks, Signature Verification"]
        OpenRouterAI["OpenRouter / LLM Inference Gateway\nSocratic Architectural Mentorship"]
    end

    User -->|Interacts with Cockpit| RendererUI
    RendererUI -->|Secure IPC| PreloadBridge
    PreloadBridge -->|Audited Channels| ElectronShell
    RendererUI -->|HTTP Bearer Requests (127.0.0.1)| LocalDaemon
    LocalDaemon -->|Spawns Ephemeral Run| LocalSandbox
    RendererUI -->|Auth Login / MFA| SupabaseAuth
    LocalDaemon -->|Verify Claims & Query RLS| SupabaseDB
    LocalDaemon -->|Create Orders & Webhooks| RazorpayGateway
    LocalDaemon -->|Socratic Diagnostic Queries| OpenRouterAI
```

### 3.2 Subsystem Breakdown

#### A. Electron Main Process (`main.js`)
- **Lifecycle Management:** Single-instance locking (`app.requestSingleInstanceLock()`), graceful teardown, crash reporting (`crashReporter`), and custom protocol handling (`resync://`).
- **Dynamic Port Allocation:** Scans available ports starting from 3000 through 3050 (`findFreePort()`). If port 3000 is occupied by another local service, the daemon automatically shifts ports and passes the active port to the renderer.
- **Process Isolation:** Spawns BrowserWindow with `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true`. Intercepts all external URL navigations via `webContents.on("will-navigate")` and delegates them to the system browser via `shell.openExternal()`.

#### B. Preload Context Bridge (`preload.js`)
- Exposes a minimal, strictly audited API via `contextBridge.exposeInMainWorld("api", { ... })`.
- Prevents malicious or compromised scripts from accessing native Node.js primitives (`fs`, `child_process`, `net`, `os`).

#### C. Local Microservice Daemon (`src/server.js`)
- Embedded Express microservice listening exclusively on `127.0.0.1`.
- Serves API routes:
  - `/api/client/submissions/evaluate`: Code evaluation and grading.
  - `/api/client/ai/diagnostic`: Socratic AI debugging suggestions.
  - `/api/client/billing/*`: Razorpay order creation and signature verification.
  - `/api/admin/*`: MFA-protected telemetry, audit logs, and metrics.
- Enforces defensive security headers: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and customized `Content-Security-Policy`.

---

## 4. Polyglot Multi-File Sandbox & Execution Engine

### 4.1 Ephemeral Workspace Lifecycle
Every execution triggered in the CodeSpace follows a strict 9-step lifecycle:

```mermaid
sequenceDiagram
    autonumber
    actor User as Student
    participant UI as CodeSpace UI
    participant Daemon as Express Daemon
    participant Sandbox as Local Sandbox Runner
    participant OS as Host OS Process
    participant Engine as Evaluator Engine

    User->>UI: Clicks "Run Tests" / "Submit Solution"
    UI->>Daemon: POST /api/client/submissions/evaluate
    Daemon->>Sandbox: Initialize Workspace
    Sandbox->>Sandbox: Create os.tmpdir()/resync-sandbox/run-<id>
    Sandbox->>Sandbox: Validate & unpack files (traversal checks)
    Sandbox->>Sandbox: Scrub environment variables
    Sandbox->>OS: Spawn unprivileged child process with stripped env
    Note over OS: 5000ms hard timeout & 64KB buffer cap
    OS-->>Sandbox: Process completes / Timed out (taskkill/SIGKILL)
    Sandbox->>Engine: Capture stdout, stderr, exit code & timing
    Engine->>Engine: Normalize output & evaluate 100-pt rubric
    Sandbox->>Sandbox: Clean up workspace directory (rm -rf)
    Engine-->>Daemon: Return structured evaluation report
    Daemon-->>UI: HTTP 200 JSON Response
    UI-->>User: Render rubric scores, terminal output & test badges
```

### 4.2 Polyglot Language Matrix & Runner Adapters
The sandbox executes 5 programming languages with native toolchains:

| Language | Runtime / Compiler | File Entry Point | Test Harness | Memory Cap | Hard Timeout |
|:---|:---|:---|:---|:---|:---|
| **Python** | Python 3.10+ | `main.py` / `solution.py` | `harness.py` | 128 MB | 5,000 ms |
| **JavaScript** | Node.js v20+ / v24+ | `index.js` / `solution.js` | `harness.js` | 128 MB | 5,000 ms |
| **Java** | OpenJDK 17+ | `Solution.java` | `Runner.java` | 256 MB | 5,000 ms |
| **C** | GCC (C17 standard) | `solution.c` | Native compiled binary | 64 MB | 5,000 ms |
| **C++** | G++ (C++17 standard) | `solution.cpp` | Native compiled binary | 64 MB | 5,000 ms |

### 4.3 Sandbox Hardening & Security Controls
1. **Environment Scrubbing (`getStrippedEnvironment()`):** User code executes in a stripped environment retaining only bare operating system essentials (`PATH`, `TEMP`, `SYSTEMROOT`). All parent process secrets—including Supabase JWT service keys, Razorpay API secrets, and cloud credentials—are explicitly purged.
2. **Path Traversal Guards (`unpackWorkspaceFiles()`):** Rejects any file payload containing `..`, absolute paths (e.g. `/etc/passwd`, `C:\Windows`), drive letters, null bytes (`\0`), or collisions with reserved harness files (`harness.py`, `Runner.java`).
3. **Execution Caps:**
   - **Max Files:** Capped at 50 files per challenge run.
   - **Max File Size:** Capped at 64 KB per individual file.
   - **Max Output Buffer:** Capped at 64 KB (`MAX_OUTPUT_BYTES`) to prevent infinite `while(true) print()` memory exhaustion attacks.
4. **Process Tree Termination:** Runaway processes or infinite loops are terminated via process tree kill (`taskkill /F /T` on Windows or `SIGKILL` on POSIX) immediately at the 5,000ms timeout boundary.

---

## 5. The Calibrated 100-Point Rubric & Grading Engine

### 5.1 Rubric Weighting & Evaluation Dimensions
Rather than a binary pass/fail check, Re-Sync calculates an authoritative **100-point rubric** across five quantitative engineering dimensions:

```mermaid
pie title Calibrated 100-Point Evaluation Rubric
    "Functional Correctness" : 60
    "Security & Boundary Integrity" : 15
    "Robustness & Fault Tolerance" : 10
    "Execution Efficiency & Timing" : 10
    "Maintainability & Code Quality" : 5
```

| Dimension | Points | Description & Evaluation Method |
|:---|:---:|:---|
| **Functional Correctness** | **60 pts** | Exact output matching, assertion validity, and state transition correctness against visible and hidden challenge specifications. |
| **Security & Boundary Integrity** | **15 pts** | Absence of memory leaks, buffer overflow protections, thread safety, authentication validation, and rejection of malformed inputs. |
| **Robustness & Fault Tolerance** | **10 pts** | Resiliency against partial node failures, network packet loss, socket disconnection recovery, and non-fatal error handling. |
| **Execution Efficiency & Timing** | **10 pts** | Wall-clock execution latency benchmarking, CPU cycle limits, and asymptotic algorithmic complexity compliance. |
| **Maintainability & Code Quality** | **5 pts** | Structural complexity checks, absence of cyclomatic excess, clean module decomposition, and linter conformance. |

### 5.2 Hard Gates & Semantic Comparison
- **Hard Gate Requirement:** A submission must achieve **100% on Functional Correctness (60/60)** to unlock scores in the remaining dimensions. If functional tests fail, the submission cannot pass.
- **Semantic Normalization:** Outputs are compared using `semanticDeepEqual()`, normalizing trailing whitespace, line endings (`\r\n` vs `\n`), JSON key orderings, and floating-point approximations.

---

## 6. The 24-Challenge Canonical Catalog & Progression

Re-Sync ships with **24 canonical challenges** evenly distributed across 4 difficulty tiers. Every challenge contains starter code, module dependencies, visible test cases, and hidden boundary test cases.

```mermaid
graph LR
    subgraph Tier1["BEGINNER (6 Challenges)"]
        T1A["Single-Node Algorithms"]
        T1B["Socket Basics"]
        T1C["Memory Pointers"]
    end
    subgraph Tier2["INTERMEDIATE (6 Challenges)"]
        T2A["Concurrent Mutexes"]
        T2B["Deadlock Prevention"]
        T2C["Multi-Threaded Pools"]
    end
    subgraph Tier3["ADVANCED (6 Challenges)"]
        T3A["Distributed Log Consensus"]
        T3B["Fault-Tolerant Heartbeats"]
        T3C["Network DAG Serialization"]
    end
    subgraph Tier4["EXPERT (6 Challenges)"]
        T4A["Byzantine Fault Tolerance"]
        T4B["Distributed Raft Protocol"]
        T4C["Zero-Knowledge Cryptographic Flow"]
    end

    Tier1 --> Tier2 --> Tier3 --> Tier4
```

### 6.1 Catalog Tier Breakdown
1. **Tier 1: Beginner (6 Codebases)**
   - Focus: Foundational systems programming, input/output serialization, basic socket client/server connections, and memory allocation basics.
2. **Tier 2: Intermediate (6 Codebases)**
   - Focus: Multithreading, thread safety, mutex locks, condition variables, circular buffer synchronization, and deadlock detection.
3. **Tier 3: Advanced (6 Codebases)**
   - Focus: Distributed cluster state management, master-worker task scheduling, network partitioning simulation, and DAG dependency execution.
4. **Tier 4: Expert (6 Codebases)**
   - Focus: Raft consensus leader election and log replication, Byzantine fault recovery, high-throughput lock-free queues, and cryptographic authentication.

### 6.2 Zero-Leakage Client Projection
The catalog loader enforces a strict projection filter (`filterClientChallenge()`):
- **Client Receives:** Challenge metadata, requirements description, file scaffolding, and visible sample test assertions.
- **Server Retains:** Hidden verification test assertions, reference benchmark solutions, and private grading rubric weights. Hidden tests are never transmitted to the client renderer.

---

## 7. Architect AI: Socratic Engineering Mentor & Anti-Leak Shield

### 7.1 The Anti-Cheat Crisis & Socratic Philosophy
Commercial coding assistants act as "answer vending machines," which destroys educational outcomes. The **Architect AI** in Re-Sync functions as a **Socratic Engineering Mentor**:
- It never provides complete functions, working implementations, or copy-paste code.
- It asks targeted diagnostic questions to guide the student toward identifying their own logic flaws, race conditions, or off-by-one errors.

### 7.2 Pre-Provider Inspection Engine (`architect-policy.js`)
Before any prompt is transmitted to the upstream LLM provider, it passes through a deterministic regex and structural inspection engine:

```mermaid
flowchart TD
    UserPrompt["Student Diagnostic Query / Chat Message"] --> PolicyCheck{"Pre-Provider Policy Check (architect-policy.js)"}
    
    PolicyCheck -->|"Solution Demand Detected\n('give me code', 'write the function')"| LocalIntercept["Intercept Locally (Zero LLM Tokens)"]
    LocalIntercept --> SocraticHint["Return Deterministic Level 1-2 Socratic Hint"]
    
    PolicyCheck -->|"Legitimate Reasoning Request\n('Why does node 2 deadlock?')"| BuildPrompt["Assemble Secure Socratic Prompt\n(System Redlines + Challenge Context)"]
    BuildPrompt --> UpstreamLLM["OpenRouter / LLM Inference"]
    UpstreamLLM --> OutputAudit{"Post-Generation Output Guard"}
    OutputAudit -->|"Contains >20 lines code or solution"| Scrub["Scrub code & replace with conceptual explanation"]
    OutputAudit -->|"Compliant Socratic Guidance"| Deliver["Deliver Socratic Mentorship to User"]
    SocraticHint --> Deliver
    Scrub --> Deliver
```

### 7.3 Four-Level Progressive Hint Hierarchy
When students request assistance, the advisor unlocks hints progressively:
- **Level 1 (High-Level Concept):** Identifies the general conceptual domain (e.g. *"Consider how mutex acquisition order affects lock cycles"*).
- **Level 2 (Diagnostic Question):** Guides student attention to specific code areas (e.g. *"What happens if Node B receives a packet before Node A finishes its handshake?"*).
- **Level 3 (Structural Clue):** Highlights data structure or algorithmic invariants without code (e.g. *"Ensure your sequence numbers monotonically increase across thread boundaries"*).
- **Level 4 (Pseudocode Pattern):** High-level abstract pseudocode pattern (maximum 5 lines, completely devoid of challenge-specific identifiers).

---

## 8. Cloud Persistence, Identity & Monetization Engine

### 8.1 Supabase Identity & Data Model
Re-Sync utilizes Supabase for persistent identity and role authorization:

```mermaid
erDiagram
    USERS ||--o{ PROFILES : "has profile"
    USERS ||--o{ USER_ROLES : "assigned role"
    USERS ||--o{ PAYMENT_ORDERS : "places"
    USERS ||--o{ ENTITLEMENTS : "owns"
    USERS ||--o{ ADMIN_AUDIT_LOGS : "operator of"

    PROFILES {
        uuid id PK
        string username
        string full_name
        timestamp created_at
    }

    USER_ROLES {
        uuid id PK
        uuid user_id FK
        string role "user | specialist | admin"
        timestamp granted_at
    }

    PAYMENT_ORDERS {
        string order_id PK
        uuid user_id FK
        string plan_id "specialist_monthly"
        int amount "99900 paise"
        string currency "INR"
        string status "created | paid | failed"
        timestamp created_at
    }

    ENTITLEMENTS {
        uuid id PK
        uuid user_id FK
        string plan_id
        boolean is_active
        timestamp expires_at
    }

    ADMIN_AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        string action
        string target_resource
        jsonb metadata
        timestamp created_at
    }
```

### 8.2 Razorpay Commercial Billing Lifecycle
1. **Server-Authoritative Pricing:** The client requests a plan upgrade. The local daemon queries the authoritative server catalog (`PLAN_CATALOG`):
   - `specialist_monthly`: ₹999 (99,900 paise).
   - Any client-submitted `amount` parameter is strictly discarded.
2. **Order Generation:** Daemon issues an authenticated API call to Razorpay, creating an order and recording a `created` row in `payment_orders`.
3. **Checkout Frame:** Desktop client opens the Razorpay modal.
4. **Timing-Safe HMAC Verification:** Upon payment completion, client submits payment ID, order ID, and signature. The server computes the expected HMAC-SHA256 signature and compares it using `crypto.timingSafeEqual()` to prevent timing side-channel attacks.
5. **Monotonic State Machine:** Order transitions from `created` to `paid`. Late or out-of-order failed webhooks are rejected from downgrading a `paid` order.
6. **Entitlement Grant:** Automatically activates the 30-day `specialist_monthly` entitlement, unlocking Tier 3 and 4 challenges.

---

## 9. Administrative Governance, Telemetry & AAL2 Security

### 9.1 Two-Tiered Administrative Defense
Administrative endpoints (`/api/admin/*`) enforce strict defense-in-depth:
- **Topology Gate:** `RESYNC_ADMIN_ENABLED === "true"` must be explicitly set in the server environment.
- **Role Verification:** Queries the database `user_roles` table directly to prevent JWT metadata spoofing.
- **AAL2 Multi-Factor Enforcement:** Admin sessions strictly require Authenticator Assurance Level 2 (AAL2 TOTP). Standard AAL1 password logins receive `HTTP 403 (MFA_REQUIRED)`.
- **Sensitive Mutation Step-Up Reauth:** Endpoints modifying user roles or billing records require recent authentication within the last 600 seconds (`maxMfaAgeSeconds: 600`).

### 9.2 Real-Time In-Memory Telemetry
The administrative portal displays real-time health telemetry captured in a rolling ring buffer:
- **Memory Gauges:** Resident Set Size (RSS), heap total, heap used, and external memory consumption.
- **Operational Error Counters:** Ring buffer tracking 4xx/5xx HTTP responses, rate limit trips, and evaluation failures.
- **Immutable Audit Trails:** Every administrative inspection and mutation is written to `admin_audit_logs`.

---

## 10. Master Quality Assurance & Test Verification Evidence

Re-Sync adheres to rigorous quality governance. The automated test suite serves as mathematical proof of system stability and security boundaries.

### 10.1 Master Operational Baseline
- **Total Test Suites:** **28 Jest Test Suites**
- **Total Passing Tests:** **545 Tests**
- **Test Pass Rate:** **100.0%**
- **Security Assessment Suite:** **16 dedicated security tests** in `test/pentagi-assessment.test.js`.

### 10.2 Suite Inventory by Subsystem

```mermaid
pie title 545 Passing Tests Distributed by Subsystem
    "Administrative Governance & Telemetry (8 Suites)" : 162
    "Security Hardening & PentAGI Lenses (3 Suites)" : 83
    "AI Advisor & Socratic Policy (5 Suites)" : 98
    "Evaluation Engine & 100-pt Rubric (3 Suites)" : 68
    "CodeSpace Runner & Sandboxing (2 Suites)" : 42
    "Payments, Billing & Webhooks (3 Suites)" : 48
    "Challenge Catalog & Packages (2 Suites)" : 32
    "Master Verification & Release Integrity (2 Suites)" : 12
```

### 10.3 Automated Release Artifact Verification
The release verification script (`scripts/verify-release-artifact.js`) audits the packaged `release/win-unpacked/resources/app.asar`:
- Verifies absence of `.env` files and production secrets.
- Verifies absence of server-side test files and harness source code.
- Confirms ASAR integrity, valid digital checksums, and Electron executable signatures.

---

## 11. User Interface & Cockpit Walkthrough

Re-Sync features a cohesive **Cyberpunk Terminal Aesthetic** with deep slate backgrounds (`#0a0e17`), neon cyan telemetry accents (`#00f0ff`), amber warnings, and emerald success indicators.

```
+-----------------------------------------------------------------------------------------+
|  RE-SYNC COCKPIT // v1.0.0                      [STATUS: CONNECTED]  [PORT: 3000]       |
+-----------------------------------------------------------------------------------------+
|  CHALLENGE SELECTOR        |  MULTI-FILE CODESPACE EDITOR         |  ARCHITECT AI ADVISOR|
|  ------------------------  |  ----------------------------------  |  --------------------|
|  [T1] Socket Buffer (Py)   |  File: solution.py    [Python 3.10]  |  [Socratic Mentor]   |
|  [T2] Mutex Deadlock (C++) |  ----------------------------------  |  "Have you inspected |
|  [T3] Raft Election (Java) |  1 | import socket, threading        |  the mutex lock order|
|  [T4] Byzantine Sync (C)   |  2 | class ClusterNode:              |  in worker.cpp at    |
|                            |  3 |     def __init__(self, id):     |  line 42?"           |
|  ------------------------  |  4 |         self.id = id            |                      |
|  NETWORK TOPOLOGY (DAG)    |  5 |         self.state = 'FOLLOWER' |  [Hint Level 2/4]    |
|  [Node 1] --> [Node 2]     |                                      |  [Request Guidance]  |
|      |           |         |  ----------------------------------  |                      |
|      v           v         |  TERMINAL & RUBRIC BREAKDOWN         |                      |
|  [Broker] --> [Worker]     |  >> Rubric: 100/100 [SYNCED]         |                      |
|                            |  >> Functional: 60/60 | Sec: 15/15   |                      |
|  [RUN TESTS] [SUBMIT]      |  >> Robust: 10/10 | Eff: 10/10       |                      |
+-----------------------------------------------------------------------------------------+
```

1. **Dashboard Interface (`src/index.html`):** Challenge catalog explorer, tier filter pills, user profile overview, entitlement tier indicator, and Razorpay upgrade modal.
2. **CodeSpace Interface (`src/scenario.html`):** Integrated Monaco editor supporting multi-file tab switching, interactive virtual DAG topology visualizer, live console terminal, rubric score gauges, and Architect AI drawer.
3. **Admin Portal (`src/admin.html`):** Telemetry dashboard, ring-buffer event graphs, memory utilization gauges, active session inspection, and MFA step-up reauthentication dialogs.

---

## 12. Complete Promotional Video Production Kit

This section provides ready-to-use production scripts, visual cues, soundbite audio tracks, and storyboards for producing promotional videos of Re-Sync.

---

### Concept A: 15–30s High-Octane Cyberpunk Teaser
**Target:** Twitter / X, Instagram Reels, YouTube Shorts, TikTok  
**Tone:** Fast, cinematic, punchy, neon-cyberpunk  
**Soundtrack:** Heavy synthesizer bass pulse, glitch transitions, mechanical impact drops.

| Time | Visual / Screen Action | On-Screen Text (OST) | Sound Effects (SFX) | Voiceover Script |
|:---|:---|:---|:---|:---|
| **0:00 - 0:03** | Black screen flashes with cyan grid lines. Zoom in rapidly on glowing Re-Sync emblem. | `SYSTEMS CANNOT BE TESTED IN ISOLATION.` | Deep sub-bass drop + high-voltage static zap | *"Traditional coding platforms test a single function. But real systems..."* |
| **0:03 - 0:07** | Cut to CodeSpace UI. Virtual network DAG cluster nodes light up as connections pulse. | `MULTI-FILE CLUSTER SIMULATION` • `5 LANGUAGES` | Data stream audio chatter + mechanical clicks | *"...run across distributed clusters. Introducing Re-Sync."* |
| **0:07 - 0:11** | Quick cuts across language adapters: Python, Node.js, OpenJDK, GCC C/C++. User clicks "Run". Terminal streams live output. | `EPHEMERAL SANDBOXING` • `5000MS HARD TIMEOUT` | Rapid terminal typing SFX + electric shutter whoosh | *"Polyglot execution. Ephemeral sandboxes. Zero cloud latency."* |
| **0:11 - 0:15** | 100-point rubric breakdown slams down: Functional 60/60, Security 15/15, Robustness 10/10. Score hits `100/100 SYNCED`. | `100-POINT CALIBRATED RUBRIC` | Metallic impact bell + laser confirmation chime | *"Calibrated 100-point rubric grading. Real-time evaluation."* |
| **0:15 - 0:18** | End card resolves with glowing logo, GitHub badge, and RK University Capstone stamp. | `RE-SYNC` • `INITIALIZE YOUR RUN` • `github.com/Meet-pandya106/Resync-App` | Ambient synth chord fade-out | *"Stop memorizing syntax. Start engineering systems. Re-Sync."* |

---

### Concept B: 60–90s Comprehensive Product Walkthrough
**Target:** GitHub README Hero, Project Landing Page, LinkedIn Showcase  
**Tone:** Polished, professional, authoritative, engineering-focused  
**Soundtrack:** Modern tech ambient / electronic downtempo beats.

#### Scene 1: The Systems Problem (0:00 - 0:15)
- **Visuals:** Fast montage of generic browser coding judges failing on distributed code; frustrated developer staring at `function solution()`.
- **Voiceover:** *"For decades, computer science education has evaluated code in isolated black boxes. You solve isolated algorithmic puzzles, but the moment you enter the industry, you're hit with distributed consensus, race conditions, memory leaks, and network partitions. Why aren't we learning systems where they actually run?"*

#### Scene 2: Introducing the Desktop Cockpit (0:15 - 0:35)
- **Visuals:** Launching Re-Sync on Windows/macOS. Clean Cyberpunk desktop cockpit loads instantly. Browsing 24 challenges across Beginner, Intermediate, Advanced, and Expert tiers.
- **Voiceover:** *"Meet Re-Sync: an educational desktop systems-simulation platform built from the ground up for modern systems engineers. Featuring native multi-file project simulation, Re-Sync runs completely on your workstation—giving you zero-latency compilation across Python, JavaScript, Java, C, and C++."*

#### Scene 3: The Ephemeral Execution Sandbox & DAG Topology (0:35 - 0:55)
- **Visuals:** Inside CodeSpace (`scenario.html`). Monaco editor splits with interactive DAG node network. User modifies a Raft leader election algorithm in `server.py` and worker in `node.c`. Clicking "Execute" shows real-time terminal output and process termination.
- **Voiceover:** *"Every run generates an isolated, ephemeral workspace. Secrets are stripped, path traversal attacks are blocked, and runaway processes are terminated at a strict 5-second hard limit. Behind the scenes, Re-Sync's evaluator compares cluster states, network packets, and execution traces against an authoritative 100-point rubric."*

#### Scene 4: Socratic Architect AI & Production Security (0:55 - 1:15)
- **Visuals:** Opening the Architect AI sidebar. User types *"Give me the solution to this deadlock"*. The Socratic filter intercepts it instantly with Level 1 conceptual guidance. Transition to Admin Portal showing AAL2 MFA TOTP verification and ring-buffer telemetry.
- **Voiceover:** *"Need help? Re-Sync's Architect AI acts as a dedicated Socratic mentor. It deterministically blocks solution cheating—guiding your reasoning without ever leaking answers. And under the hood, the entire architecture is protected by Authenticator Assurance Level 2 multi-factor authorization and timing-safe financial state machines."*

#### Scene 5: Academic Capstone & Call to Action (1:15 - 1:30)
- **Visuals:** Test suite running in terminal (`npm test` showing 28 suites, 545 passing tests). Final logo reveal with GitHub repository link.
- **Voiceover:** *"Developed as a final-year BCA capstone project at RK University, backed by 545 passing automated tests and zero compromise on security. Re-Sync is ready. Clone the repo, launch the cockpit, and synchronize your systems."*

---

### Concept C: 2–3 Minute Capstone Defense & Technical Viva Pitch
**Target:** Academic Viva Examiners, University Faculty, Technical Recruiters  
**Tone:** Academically rigorous, architecture-centric, evidence-backed.

#### Key Slide & Screen Progression:
1. **Slide 1 / Screen 1 (0:00 - 0:30):** Title slide and project objectives at RK University. Comparison matrix between Re-Sync vs LeetCode vs HackerRank.
2. **Slide 2 / Screen 2 (0:30 - 1:00):** System Architecture Diagram walk-through: Electron main process, IPC context bridge, local Express microservice daemon, and Supabase PostgreSQL schema.
3. **Slide 3 / Screen 3 (1:00 - 1:30):** Live demonstration of CodeSpace: multi-node DAG execution, child-process sandboxing, and the 100-point rubric calculation (60/15/10/10/5).
4. **Slide 4 / Screen 4 (1:30 - 2:00):** Security boundary analysis: AAL2 MFA TOTP enforcement, regex pre-provider AI anti-leak filters, and timing-safe HMAC Razorpay billing verification.
5. **Slide 5 / Screen 5 (2:00 - 2:30):** Testing evidence & forensic audit: 28 test suites, 545 passing assertions, and the ASAR release packaging audit.

---

### 12.4 Promotional Asset Soundbites & Taglines
- **Primary Tagline:** *"Systems cannot be tested in isolation."*
- **Secondary Tagline:** *"Stop memorizing syntax. Start engineering systems."*
- **Feature One-Liners:**
  - *"5 Languages. Zero Cloud Latency. Pure Desktop Performance."*
  - *"Ephemeral child-process sandboxes with 5000ms hard limits."*
  - *"Calibrated 100-point scoring: Functionality, Security, Robustness, Efficiency, and Quality."*
  - *"The Socratic AI Advisor: Real engineering mentorship, zero solution leakage."*
  - *"545 automated test assertions. 100% verified operational baseline."*

---

*Authored and verified for the Re-Sync Capstone Repository (`c:\Resync-App`). All architectural specifications, security boundaries, and test metrics correspond directly to authoritative codebase implementation.*

# RE-SYNC — TARGET ARCHITECTURE SPECIFICATION
## Document 04: Component Architecture, Topology, Execution Lifecycles & Infrastructure Resilience

**Document ID:** `DOC-RESYNC-ARCH-04`  
**Classification:** Target Architecture Design Specification & Production Topology  
**Authors:** Principal Software Architect, DevSecOps Engineer, Systems Engineer  
**Date:** October 14, 2026  
**Status:** Recommended Production Design  
**Target Repository:** `c:\Resync-App`  

---

### 1. System Context Diagram (C4 Level 1)

The C4 Level 1 Context diagram illustrates the boundary between the Re-Sync system, its human actors, and external third-party cloud platforms:

```mermaid
flowchart TD
    User["Operator / Student<br/>(Desktop End-User)"]
    Admin["Re-Sync Administrator<br/>(Content Author / DevSecOps)"]
    
    subgraph ReSyncSystem ["Re-Sync Gaming & Learning Platform"]
        DesktopApp["Re-Sync Desktop Client<br/>(Electron Package - Untrusted Tier)"]
        CloudBackend["Re-Sync Cloud Services<br/>(Authoritative API & Execution Cluster)"]
    end
    
    subgraph ExternalPlatforms ["External Cloud Providers"]
        Supabase["Supabase Cloud<br/>(Auth, PostgreSQL, Storage, RLS)"]
        Razorpay["Razorpay Gateway<br/>(Order Creation, UPI/Card Checkout, Webhooks)"]
        OpenRouter["OpenRouter Multi-Model Gateway<br/>(GPT-4o Mini / Claude 3.5 Sonnet Inference)"]
    end

    User -->|Interacts with terminal UI, writes code,<br/>solves graph nodes, views HUD telemetry| DesktopApp
    Admin -->|Authors scenario challenges, manages RLS,<br/>monitors infrastructure telemetry & error rates| CloudBackend
    
    DesktopApp -->|HTTPS REST API (api.resync.app)<br/>Bearer Supabase JWT + Trace Headers| CloudBackend
    DesktopApp -->|Direct OAuth kickoff & token refresh<br/>(Public Anon Key)| Supabase
    DesktopApp -->|Invokes Standard Checkout Modal<br/>(Public Key ID rzp_test_* / rzp_live_*)| Razorpay
    
    CloudBackend -->|Validates JWTs, persists submissions, updates progress<br/>(Service Role Key - Cloud Only)| Supabase
    CloudBackend -->|Generates orders, verifies webhook HMAC signatures<br/>(Key Secret - Cloud Only)| Razorpay
    CloudBackend -->|Dispatches diagnostic prompts & receives structured JSON<br/>(OpenRouter Key - Cloud Only)| OpenRouter
    Razorpay -->|Server-to-server webhook delivery<br/>(POST /api/v1/webhooks/razorpay)| CloudBackend
```

---

### 2. Container Diagram (C4 Level 2)

The C4 Level 2 Container diagram details high-level runtimes, communication protocols, and isolation boundaries:

```mermaid
flowchart TD
    subgraph ClientDevice ["Client Tier (Untrusted User Environment)"]
        subgraph ElectronClient ["Electron Desktop Package (v31.x)"]
            MainProc["Electron Main Process<br/>• Window Lifecycle Management<br/>• Single-Instance Mutex Lock<br/>• Protocol Handler (resync://)<br/>• Hardened WebPreferences & Sandboxing"]
            PreloadScript["Hardened Preload Bridge<br/>• contextBridge API Isolation<br/>• Whitelisted IPC Invariants"]
            RendererUI["Renderer Process (HTML5/CSS/ES6)<br/>• Monaco Code Editor Instance<br/>• Cyberpunk Canvas DAG Engine<br/>• Terminal HUD & Audio Engine<br/>• Local State & Coordinate Cache"]
        end
    end

    subgraph CloudInfra ["Hosted Backend Tier (Managed Cloud PaaS / VPC)"]
        ReverseProxy["Edge Gateway (Cloudflare / Caddy)<br/>• TLS 1.3 Termination & HSTS<br/>• DDoS Protection & Global Rate Limiting<br/>• Request Body Quotas (Max 100KB)"]
        
        subgraph BackendApp ["Authoritative Node.js / Express API Cluster"]
            AuthModule["Auth & Session Guard<br/>(Supabase JWT Verification)"]
            OrderModule["Commerce Engine<br/>(Razorpay Catalog & Verifier)"]
            SubmissionOrch["Submission Orchestrator<br/>(Payload Sanitizer & Dispatcher)"]
            WebhookHandler["Webhook Ingestion Engine<br/>(Raw HMAC Buffer Verifier)"]
            AIGateway["AI Advisory Gateway<br/>(OpenRouter SDK & Fallback Manager)"]
        end
        
        JobQueue[("Redis BullMQ Cluster<br/>Persistent Submission Queue")]
        
        subgraph ExecutionCluster ["Execution Tier (Hardened Worker Fleet)"]
            WorkerAgent["Worker Dispatcher Agent<br/>(Job Consumer & cgroups Manager)"]
            Runner["Ephemeral Sandbox Container (Judge0 / gVisor)<br/>• Disposable tmpfs workspace<br/>• Zero Network Access (--net=none)<br/>• cgroups v2 caps: 256MB RAM, 1 CPU, 64 PIDs<br/>• Read-only compiler rootfs"]
        end
    end

    RendererUI -->|IPC via contextBridge| PreloadScript
    PreloadScript -->|Safe IPC invoke/send| MainProc
    RendererUI -- "HTTPS REST (Bearer JWT)" --> ReverseProxy
    ReverseProxy --> AuthModule
    AuthModule --> SubmissionOrch
    SubmissionOrch --> JobQueue
    JobQueue --> WorkerAgent
    WorkerAgent --> Runner
    WorkerAgent --> SubmissionOrch
    SubmissionOrch --> AIGateway
    SubmissionOrch -->|PostgreSQL Wire| Supabase
```

---

### 3. Component Architecture (C4 Level 3)

#### 3.1 Cloud API Service Components (Node.js / Express)
The cloud API service is structured into modular, decoupled layers adhering to clean architectural principles:

```mermaid
flowchart TD
    subgraph CloudAPIService ["Authoritative Cloud API Service (api.resync.app)"]
        Router["Express HTTP Router & Middleware Pipeline"]
        
        subgraph MiddlewarePipeline ["Security & Telemetry Middleware"]
            HelmetMW["Helmet.js (HSTS, CSP, Headers)"]
            RateLimitMW["Token Bucket Rate Limiter (express-rate-limit)"]
            TraceMW["Distributed Trace Injector (X-Trace-Id)"]
            AuthMW["requireAuth Guard (Supabase JWT Verifier)"]
            RoleMW["requireSpecialist Guard (Entitlement Checker)"]
        end
        
        subgraph Controllers ["Application Route Controllers"]
            SubCtrl["Submission Controller<br/>POST /api/v1/submissions<br/>GET /api/v1/submissions/:id"]
            OrderCtrl["Commerce Controller<br/>POST /api/v1/orders<br/>POST /api/v1/verify-payment"]
            WebhookCtrl["Webhook Controller<br/>POST /api/v1/webhooks/razorpay"]
            AICtrl["AI Advisory Controller<br/>POST /api/v1/ai-diagnose"]
            AcctCtrl["Account Controller<br/>DELETE /api/v1/account"]
        end
        
        subgraph Services ["Core Domain Services"]
            OrderFactory["Order Factory & Plan Catalog (Server-Side Pricing)"]
            JobProducer["Queue Job Producer (BullMQ client)"]
            CryptoVerifier["HMAC Signature Verifier (timingSafeEqual)"]
            AIEvaluator["AI Prompt Orchestrator & Zod Schema Validator"]
            DBAdapter["Supabase Database Client (Connection Pooler)"]
        end
    end

    Router --> HelmetMW --> RateLimitMW --> TraceMW --> AuthMW
    AuthMW --> SubCtrl & OrderCtrl & AICtrl & AcctCtrl
    RateLimitMW --> WebhookCtrl
    
    SubCtrl --> JobProducer
    OrderCtrl --> OrderFactory & CryptoVerifier & DBAdapter
    WebhookCtrl --> CryptoVerifier & DBAdapter
    AICtrl --> AIEvaluator
    AcctCtrl --> DBAdapter
```

#### 3.2 Execution Sandbox Node Components
Each sandbox worker node isolates hostile student code from the operating system:

```mermaid
flowchart TD
    subgraph SandboxWorkerNode ["Sandbox Execution Worker Node (Ubuntu Linux 24.04 LTS)"]
        QueueConsumer["BullMQ Worker Agent (Node.js / TypeScript)"]
        
        subgraph SandboxOrchestrator ["Container Orchestrator"]
            PoolMgr["Container Pool Manager (Pre-warmed base containers)"]
            CgroupController["Linux cgroups v2 Enforcer<br/>• cpu.max: 100000 100000 (1 CPU)<br/>• memory.max: 268435456 (256MB)<br/>• pids.max: 64"]
            SeccompLoader["Seccomp-BPF Syscall Filter Loader"]
            NetLocker["Network Namespace Isolator (--net=none)"]
        end
        
        subgraph ExecutionSandbox ["Ephemeral Container Instance (gVisor runsc)"]
            TmpfsWorkspace["Ephemeral tmpfs /workspace (Memory-backed, max 16MB)"]
            CompilerRuntime["Read-Only Toolchain Mount<br/>• Python 3.12 / Node 20 / GCC 13 / Go 1.22"]
            BehavioralHarness["Language Test Runner Harness"]
        end
        
        subgraph TelemetrySink ["Worker Observability"]
            ResourceMonitor["CPU / RSS Memory Sampler"]
            LogScrubber["Stdout / Stderr Redaction Filter"]
        end
    end

    QueueConsumer --> PoolMgr
    PoolMgr --> CgroupController & SeccompLoader & NetLocker
    CgroupController & SeccompLoader & NetLocker --> ExecutionSandbox
    ExecutionSandbox --> ResourceMonitor & LogScrubber
    LogScrubber --> QueueConsumer
```

---

### 4. Zero-Trust Physical Infrastructure & Network Topology

The production architecture enforces a **Zero-Trust Network Architecture (ZTNA)**. The worker nodes and database reside in private subnets with strictly restricted egress:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ PUBLIC INTERNET                                                                        │
│ • Desktop Electron Clients                                                            │
│ • Razorpay Inbound Webhook Dispatchers                                                │
└────────────────────────────────────┬───────────────────────────────────────────────────┘
                                     │ HTTPS (Port 443)
                                     ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ EDGE LAYER (Cloudflare Edge Network)                                                   │
│ • Anycast DNS, DDoS Mitigation, WAF Rules, TLS 1.3 Termination                         │
│ • IP Rate Limiting (Max 120 req/min/IP)                                                │
│ • Origin Shield to API Gateway                                                         │
└────────────────────────────────────┬───────────────────────────────────────────────────┘
                                     │ Encrypted Origin Tunnel (Cloudflare Tunnel)
                                     ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ CLOUD VPC / PRIVATE NETWORK (RFC 1918: 10.100.0.0/16)                                  │
│                                                                                        │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │ PUBLIC SUBNET (10.100.1.0/24)                                                    │  │
│  │ • Reverse Proxy / Load Balancer (Caddy / HAProxy)                                │  │
│  └───────────────────────────────────┬──────────────────────────────────────────────┘  │
│                                      │ Internal HTTP
│                                      ▼
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │ APPLICATION SUBNET (10.100.2.0/24)                                               │  │
│  │ • Clustered Node.js API Instances (Active-Active, Auto-Scaling 2–4 Nodes)         │  │
│  │ • Outbound Egress: Allowed strictly to Supabase (5432) & OpenRouter/Razorpay (443)│  │
│  └───────────────────┬───────────────────────────────────┬──────────────────────────┘  │
│                      │                                   │                             │
│       Job Push/Pull  │                     Internal IPC  │                             │
│                      ▼                                   ▼                             │
│  ┌───────────────────────────────────┐   ┌──────────────────────────────────────────┐  │
│  │ QUEUE SUBNET (10.100.3.0/24)      │   │ WORKER SUBNET (10.100.4.0/24)            │  │
│  │ • Managed Redis BullMQ Instance   │   │ • Dedicated Linux Sandbox Host Fleet     │  │
│  │ • Private Auth Required           │   │ • gVisor (runsc) Sandbox Runtimes        │  │
│  │ • AOF Persistence Enabled         │   │ • OUTBOUND EGRESS: 100% BLOCKED          │  │
│  └───────────────────────────────────┘   └──────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

### 5. Component Ownership & Responsibility Matrix

| Component | Physical Host | Primary Responsibilities | Data Access Permissions | Trust Level | Strict Architectural Boundaries |
|---|---|---|---|:---:|---|
| **Electron Renderer** | Client Desktop | Renders DAG canvas, Monaco code editor, terminal output, HUD gauges, audio. | Reads/writes `localStorage` (cached coordinates, preferences). | **UNTRUSTED** | MUST NOT evaluate code correctness, issue entitlements, calculate XP, or hold merchant secrets. |
| **Electron Main Process** | Client Desktop | Window management, single instance lock, protocol registration (`resync://`), navigation guard. | Desktop OS filesystem (crash dumps only). | **SEMI-TRUSTED (Local)** | MUST NOT spawn local servers with cloud secrets or execute untrusted shell scripts. |
| **Edge Gateway** | Cloudflare Edge | TLS 1.3 termination, rate limiting, request size enforcement (max 100KB), DDoS mitigation. | HTTP headers & connection telemetry. | **TRUSTED** | MUST NOT alter payload bodies or modify authentication headers. |
| **Authoritative API** | Cloud PaaS | Route handling, JWT session validation, input sanitization, order creation, payment verification, DB persistence. | Full read/write to Supabase via Service Role Key (Server-side). | **HIGHLY TRUSTED** | MUST NOT compile or execute untrusted code in its own process. |
| **Execution Sandbox** | Worker Pool | Compiles and executes user code in isolated containers with zero network access and strict quotas. | Ephemeral `tmpfs` per-job workspace; read-only compilers. | **SANDBOXED / HOSTILE** | MUST NOT access host filesystem, cloud metadata, backend network, or persistent disks. |
| **Deterministic Evaluator** | Worker / API | Executes behavioral assertions against test vectors; issues authoritative PASS/FAIL and exploit score. | Test definitions, test inputs, expected outputs. | **AUTHORITATIVE** | MUST NOT rely on AI LLM generation for pass/fail decisions. |
| **AI Advisory Service** | Cloud (OpenRouter) | Explains compiler errors, diagnoses logic flaws, generates contextual Socratic hints. | Redacted student code, compiler stderr, test execution summaries. | **ADVISORY ONLY** | MUST NOT award XP, unlock scenario nodes, mutate entitlements, or access user database records. |

---

### 6. End-to-End Submission Execution Trace

```mermaid
sequenceDiagram
    autonumber
    actor Player as Operator / Student
    participant UI as Monaco Editor / HUD
    participant API as Cloud API Gateway (Express)
    participant Redis as BullMQ Job Queue
    participant Worker as Sandbox Dispatcher Agent
    participant Box as gVisor Container (runsc)
    participant Harness as Behavioral Test Harness
    participant AI as OpenRouter AI Gateway
    participant DB as Supabase PostgreSQL

    Player->>UI: Clicks "INITIALIZE SYNC / RUN SUITE"
    UI->>API: POST /api/v1/submissions<br/>Headers: Authorization: Bearer <JWT>, X-Trace-Id: trace-99a<br/>Body: { challenge_id: "py-sanitizer", language: "python", code: "..." }
    
    activate API
    API->>API: 1. Verify Supabase JWT & extract user_id
    API->>API: 2. Enforce IP & user rate limit (max 10 req/min)
    API->>API: 3. Verify scenario clearance entitlement (GUEST vs SPECIALIST)
    API->>API: 4. Validate payload size (<64KB)
    API->>Redis: Enqueue submission job (job_id: "job-881", user_id, code, lang)
    API-->>UI: 202 Accepted { submission_id: "sub-881", status: "QUEUED", queue_position: 1 }
    deactivate API

    activate Worker
    Redis->>Worker: Dequeue job "job-881"
    Worker->>Worker: 1. Provision isolated tmpfs workspace (/dev/shm/job-881)
    Worker->>Worker: 2. Write submission code to disk
    Worker->>Worker: 3. Set cgroups v2 limits (CPU: 1.0, RAM: 256MB, PIDs: 64)
    Worker->>Box: Spawn gVisor container with --net=none and tmpfs mount
    
    activate Box
    Box->>Box: Compile code (if C++/Java/Go) or prepare interpreter (Python/Node)
    Box->>Harness: Execute behavioral test vectors (stdin -> stdout)
    Harness-->>Box: Captured stdout, stderr, execution duration, exit code
    deactivate Box

    Worker->>Worker: Collect results & purge tmpfs workspace immediately
    Worker-->>API: Worker Result Event { job_id: "job-881", exit_code: 0, passed_count: 5, total_count: 5 }
    deactivate Worker

    activate API
    API->>DB: INSERT INTO submissions & UPDATE user_progress (XP, Exploit Rate)
    
    alt If any test failed OR player requested AI advice
        API->>AI: POST /api/v1/chat/completions (OpenRouter)<br/>System: Cybernetic Socratic Tutor<br/>User: <user_code>...</user_code> + <test_diff>...
        AI-->>API: Validated JSON: { diagnosis, root_cause, hint_level_1, security_risk }
    end
    
    API-->>UI: 200 OK Complete Evaluation Telemetry<br/>{ status: "PASSED", exploit_rate: 0, test_results: [...], ai_advisor: {...} }
    deactivate API

    UI->>Player: Audio Success Chime + HUD Update + DAG Node State to "RESOLVED"
```

---

### 7. High-Availability, Scalability & Disaster Recovery (HA/DR)

#### 7.1 High Availability Architecture
- **API Stateless Clustering:** Node.js Express instances run in an Active-Active configuration across two availability zones behind an Application Load Balancer. Sessions are stateless (JWT validated via cryptographic signature), allowing instant failover.
- **Queue Fault Tolerance:** BullMQ operates on Redis with Append-Only File (AOF) persistence enabled (`appendfsync everysec`). If a worker crashes mid-execution, BullMQ’s stalled-job watchdog automatically moves the job back to the active queue or routes to the Dead-Letter Queue (DLQ).
- **Worker Auto-Scaling:** Sandbox worker hosts autoscale based on `resync_queue_depth`:
  - **Baseline:** 1 Dedicated Node (handles up to 30 concurrent compilations).
  - **Scale-Up Trigger:** Queue depth > 10 jobs for > 30 seconds -> spawns 2nd worker node.
  - **Scale-Down Trigger:** Queue depth = 0 for > 10 minutes -> scales down to baseline.

#### 7.2 Disaster Recovery & Business Continuity
- **Recovery Point Objective (RPO):** **< 1 Hour.** Achieved via automated hourly encrypted logical pg_dump snapshots to S3/R2 storage ($1.00/mo) supplemented by Supabase daily backups, without requiring a $100/mo enterprise PITR add-on during initial launch.
- **Recovery Time Objective (RTO):** **< 15 Minutes.** Entire API and worker cluster deployable via Infrastructure-as-Code (Terraform / Docker Compose) and restorable from latest hourly snapshot.
- **Disaster Recovery Playbook:**
  1. *Database Outage:* Point API to standby read-replica in secondary region; activate degraded read-only mode for scenario viewing.
  2. *Worker Fleet Failure:* Route submission jobs temporarily to backup Judge0 SaaS endpoint via configurable environment variable `EXECUTION_PROVIDER=judge0_saas`.
  3. *AI Gateway Failure:* Circuit breaker disables AI diagnostics; deterministic test evaluation continues without interruption.

#### 7.3 Database Governance & Forward-Only Migration Standard
- **Zero-Downtime Forward Migrations:** The target database governance enforces a strict **Forward-Only Migration Standard**. Destructive rollback scripts dropping core tables (`DROP TABLE CASCADE`) are permanently forbidden.
- **Rollback via Inversion:** Structural rollbacks are executed by generating new, additive forward migrations that invert previous logic without risking catastrophic loss of user entitlements or historical progress.
- **Pre-Migration Snapshot Gate:** Every production schema migration requires an automated logical pre-migration snapshot (`pg_dump`) validated before DDL execution.

---

### 8. Distributed Tracing & Telemetry Architecture

To enable instant debugging across the distributed boundary, all network events propagate a standardized **W3C Trace Context**:

```
[Electron Desktop UI]
  └─ Header: X-Trace-Id: "trace-7f8e3b-..."
     │
     ▼
[Edge Gateway / Cloudflare]
  └─ Injects: CF-Ray-Id, propagates X-Trace-Id
     │
     ▼
[Cloud Express API]
  ├─ Log: [trace-7f8e3b-...] Submission received for user_id="usr_123"
  └─ Pushes Job Metadata: { trace_id: "trace-7f8e3b-...", ... }
     │
     ▼
[BullMQ Worker Agent]
  ├─ Log: [trace-7f8e3b-...] Spawning gVisor container for job="job_881"
  └─ Measures: { compilation_time_ms: 120, execution_time_ms: 45 }
     │
     ▼
[Supabase DB / OpenRouter AI]
  └─ Tagged Query: "/* trace_id: trace-7f8e3b-... */ INSERT INTO submissions..."
```

---

### 9. Resilient Failure Handling & Circuit Breakers

| Failure Scenario | Immediate System Impact | Automated Fallback & Circuit Breaker | Operator Experience |
|---|---|---|---|
| **AI Gateway Outage (OpenRouter Down / Timeout >3s)** | AI explanations cannot be generated. | **Graceful Degradation:** The API skips the AI call. The deterministic pass/fail result, compiler logs, and test assertions are returned immediately. | The user receives their authoritative test score and exploit rate update instantly. An informational HUD toast indicates: `"[AI ADVISOR OFFLINE — TEST RESULTS VERIFIED]"` |
| **Sandbox Execution Overload (Queue Backlog >50)** | Submissions exceed worker concurrency. | **Job Queue Throttling:** Redis BullMQ holds jobs with exponential backoff. If queue wait time exceeds 15s, returns HTTP 429 Retry-After. | Terminal HUD shows: `"[SYSTEM BUSY: COMPILATION QUEUED — POSITION #4]"` |
| **Worker Container Crash / Segfault / OOM** | Malicious submission triggers kernel OOM or segfault. | **Worker Isolation & Purge:** The worker agent captures the crash signal (SIGSEGV / SIGKILL), terminates the container, discards the tmpfs, and marks the job as `MEMORY_LIMIT_EXCEEDED` or `RUNTIME_ERROR`. Worker host is unaffected. | Terminal displays: `"[EXECUTION ERROR: Process terminated — Memory or Resource Limit Exceeded]"` |
| **Database Network Blip (Supabase Latency >5s)** | Submission results cannot be written immediately. | **Dead-Letter Queue & Local Buffer:** Results are buffered in Redis for asynchronous retry. Electron client caches completion locally in `localStorage` until uplink restores. | Progress is preserved locally and synchronized automatically upon reconnection. |

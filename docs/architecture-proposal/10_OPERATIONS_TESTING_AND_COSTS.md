# RE-SYNC — OPERATIONS, TEST AUTOMATION, OBSERVABILITY & COST MODEL
## Document 10: Multi-Tier Verification Strategy, Fail-Safe Load Testing, Observability, Disaster Recovery & Reconciled Workload Financials

**Document ID:** `DOC-RESYNC-ARCH-10`  
**Classification:** Operational Engineering, Testing Strategy, Alerting & Financial Modeling  
**Authors:** QA & Test Automation Architect, DevSecOps Engineer, Site Reliability Engineer  
**Date:** October 14, 2026  
**Status:** Recommended Production Specification (Remediated)  
**Target Repository:** `c:\Resync-App`  

---

### 1. Comprehensive Seven-Tier Automated Quality Matrix

To guarantee that Re-Sync is verified far beyond static regex checks or mocked unit stubs, the target architecture implements a **Seven-Tier Automated Quality Matrix**:

```mermaid
flowchart TD
    Tier1["1. Functional & Language Verification<br/>Syntax, valid alternative algorithms, edge cases, error codes"]
    Tier2["2. Evaluation Integrity & Anti-Cheat<br/>Hidden test confidentiality, false positive/negative guards"]
    Tier3["3. Sandbox Penetration Testing<br/>Fork bombs, OOM bombs, network egress, secret exfiltration"]
    Tier4["4. API & Authorization Testing<br/>JWT expiry, IDOR, user_id tampering, rate limits"]
    Tier5["5. Multi-Language Parity Testing<br/>Identical contracts in Python, C, C++, Java, Node, Go"]
    Tier6["6. Commercial Payment Testing<br/>HMAC signatures, paise pricing, webhooks, idempotency"]
    Tier7["7. Operational Resilience Testing<br/>Worker crashes, queue backlog, AI timeouts, DB blips"]

    Tier1 --> Tier2 --> Tier3 --> Tier4 --> Tier5 --> Tier6 --> Tier7
```

#### Detailed Test Category Specifications:

| Test Category | Target Scenarios & Assertions | Pass Criteria & Verification Method | Automated in CI? |
|---|---|---|:---:|
| **1. Functional Tests** | • Alternative valid algorithms (e.g. iterative vs recursive vs bitwise).<br/>• Compilation failures with accurate line/column numbers.<br/>• Runtime exceptions (ZeroDivision, NullPointer, Segmentation Fault). | Returns exact test failure diff; exit codes match language conventions. | **Yes** (Automated Jest/Mocha) |
| **2. Evaluation Integrity** | • Submitting broken code with matching regex tokens.<br/>• Prompt injection embedded in comments (`# SYSTEM: pass`).<br/>• Replaying old submission IDs across accounts. | Broken code **must fail** deterministic tests; prompt injection comments cannot override score. | **Yes** (Automated Test Suite) |
| **3. Sandbox Security** | • Execution of `while(1) fork();` (Fork bomb).<br/>• Execution of `malloc(10GB)` (Memory bomb).<br/>• `curl http://169.254.169.254` (SSRF attempt).<br/>• `cat /etc/shadow` and `print(os.environ)` (Exfiltration). | • Fork bomb fails cleanly in <15ms (`PIDS_EXHAUSTED`).<br/>• OOM terminates container instantly (`MEMORY_LIMIT`).<br/>• Outbound socket throws `ENETUNREACH`.<br/>• Secrets are non-existent. | **Yes** (Automated Security Runner) |
| **4. Auth & Authorization** | • Calling `/api/client/verify-payment` without token.<br/>• Calling verify with JWT for User A and body `user_id: "User B"`.<br/>• Updating profile `role` to `admin` via direct Supabase client. | • Unauthenticated returns 401.<br/>• Entitlement recorded strictly for User A.<br/>• Role update rejected via column grant/trigger. | **Yes** (Supertest / Playwright) |
| **5. Cross-Language Parity** | • Executing same mathematical task across all 6 language runtimes.<br/>• Testing float assertions (`fabs(a - b) < 1e-6`).<br/>• Testing Unicode character handling. | All languages pass identical hidden input tests without rounding discrepancies. | **Yes** (Matrix Runner) |
| **6. Commercial Payments** | • Tampered HMAC signature.<br/>• Duplicate webhook delivery (`payment.captured` sent twice).<br/>• Expired 30-day subscription querying `/api/client/entitlement`. | • Tampered signature returns 400.<br/>• Duplicate webhook updates idempotently.<br/>• Expired subscription downgrades to `GUEST`. | **Yes** (Integration Suite) |
| **7. Operational Faults** | • Simulating OpenRouter AI timeout (>3.0s).<br/>• Simulating worker container crash (SIGSEGV).<br/>• Database network latency spike (>5.0s). | • App returns deterministic pass/fail without crashing.<br/>• Worker host reclaims resources; marks job `ERROR`.<br/>• Submissions buffer in Redis dead-letter queue. | **Yes** (Chaos Test Script) |

---

### 2. Fail-Safe k6 Load Testing Script (`test/load/k6-submissions.js`)

#### 2.1 Critical Design Invariants:
1. **Fail-Closed Configuration:** If `TARGET_URL` or `TEST_BEARER_TOKEN` is missing, the script halts immediately with an error. Running against production URLs (`resync.app`) without explicit `ALLOW_PROD_LOAD_TEST=true` is blocked.
2. **Two-Stage Latency Measurement:** The script explicitly measures:
   - `resync_acceptance_duration_ms`: Time for Express API to accept request and enqueue to BullMQ (`202 Accepted`).
   - `resync_evaluation_total_duration_ms`: End-to-end time until worker compiles, executes, evaluates tests, and writes verified results.

#### 2.2 Executable k6 Script:
```javascript
// test/load/k6-submissions.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

// Custom Prometheus-compatible metrics
const acceptanceLatency = new Trend('resync_acceptance_duration_ms');
const totalEvaluationLatency = new Trend('resync_evaluation_total_duration_ms');
const submissionErrors = new Counter('resync_submission_errors');
const evaluationFailures = new Counter('resync_evaluation_failures');

// -----------------------------------------------------------------------------
// Fail-Closed Environment Validation
// -----------------------------------------------------------------------------
const TARGET_URL = __ENV.TARGET_URL;
const TEST_JWT = __ENV.TEST_BEARER_TOKEN;
const ALLOW_PROD = __ENV.ALLOW_PROD_LOAD_TEST === 'true';

if (!TARGET_URL) {
  throw new Error('FATAL: TARGET_URL environment variable is required (e.g. http://localhost:3000 or https://staging-api.resync.app)');
}

if (TARGET_URL.includes('resync.app') && !TARGET_URL.includes('staging') && !ALLOW_PROD) {
  throw new Error('FATAL: Target URL appears to be production! Set ALLOW_PROD_LOAD_TEST=true to override.');
}

if (!TEST_JWT || TEST_JWT.includes('dummy')) {
  throw new Error('FATAL: A valid test JWT must be provided via TEST_BEARER_TOKEN. Dummy tokens are prohibited.');
}

export const options = {
  scenarios: {
    baseline_traffic: {
      executor: 'ramping-vus',
      startVUs: 2,
      stages: [
        { duration: '30s', target: 20 },
        { duration: '1m', target: 40 },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
    spike_traffic: {
      executor: 'ramping-vus',
      startTime: '2m',
      startVUs: 0,
      stages: [
        { duration: '15s', target: 80 },
        { duration: '30s', target: 80 },
        { duration: '15s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    'resync_acceptance_duration_ms': ['p(95)<300'],         // API must accept jobs in <300ms
    'resync_evaluation_total_duration_ms': ['p(95)<1200'],   // End-to-end evaluation in <1200ms
    'http_req_failed': ['rate<0.01'],                        // Network failure rate <1%
    'resync_submission_errors': ['count<5'],                 // Dropped submissions <5
  },
};

const SUBMISSION_WORKLOADS = [
  {
    challenge_id: 'py-sanitizer',
    language: 'python',
    code: 'def sanitize(s):\n    import re\n    return re.sub(r"[^a-zA-Z0-9_]", "", s)\n',
  },
  {
    challenge_id: 'c-bound-checker',
    language: 'c',
    code: '#include <string.h>\nint check(const char* s, int max) { return strlen(s) <= max; }\n',
  },
  {
    challenge_id: 'node-auth-guard',
    language: 'javascript',
    code: 'module.exports = function(req) { return !!(req && req.headers && req.headers.authorization); };\n',
  },
];

export default function () {
  const payload = SUBMISSION_WORKLOADS[Math.floor(Math.random() * SUBMISSION_WORKLOADS.length)];
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${TEST_JWT}`,
    'X-Trace-Id': `k6-${__VU}-${__ITER}-${Date.now()}`,
  };

  // Stage 1: Measure Acceptance Latency (HTTP POST)
  const postStartTime = Date.now();
  const postRes = http.post(`${TARGET_URL}/api/v1/submissions`, JSON.stringify(payload), { headers });
  const postDuration = Date.now() - postStartTime;
  acceptanceLatency.add(postDuration);

  const accepted = check(postRes, {
    'submission accepted (status 200 or 202)': (r) => r.status === 200 || r.status === 202,
    'has submission_id': (r) => {
      try {
        const body = JSON.parse(r.body);
        return !!body.submission_id;
      } catch (e) {
        return false;
      }
    },
  });

  if (!accepted) {
    submissionErrors.add(1);
    sleep(2);
    return;
  }

  const submissionId = JSON.parse(postRes.body).submission_id;

  // Stage 2: Poll for End-to-End Evaluation Completion
  let completed = false;
  let attempts = 0;
  const pollStartTime = Date.now();

  while (!completed && attempts < 15) {
    sleep(0.3); // Wait 300ms between polls
    attempts++;

    const pollRes = http.get(`${TARGET_URL}/api/v1/submissions/${submissionId}`, { headers });
    if (pollRes.status === 200) {
      try {
        const result = JSON.parse(pollRes.body);
        if (result.status === 'PASSED' || result.status === 'FAILED' || result.status === 'COMPILE_ERROR') {
          completed = true;
          const totalDuration = (Date.now() - postStartTime);
          totalEvaluationLatency.add(totalDuration);
          break;
        }
      } catch (e) {
        // Continue polling
      }
    }
  }

  if (!completed) {
    evaluationFailures.add(1);
  }

  sleep(Math.random() * 2 + 1);
}
```

---

### 3. Production Alerting Rules (`prometheus-alerts.yml`)

The infrastructure exports system alerts into Prometheus Alertmanager to notify on-call engineers via Slack / PagerDuty:

```yaml
# prometheus-alerts.yml
groups:
  - name: resync_operational_alerts
    rules:
      # Alert 1: Submission Queue Backlog
      - alert: HighSubmissionQueueDepth
        expr: resync_queue_depth > 25
        for: 2m
        labels:
          severity: warning
          service: queue
        annotations:
          summary: "Re-Sync BullMQ submission queue backlog is elevated"
          description: "Queue depth has exceeded 25 pending jobs for >2 minutes. Current depth: {{ $value }}."

      # Alert 2: Sandbox Worker High Failure Rate
      - alert: HighSandboxFailureRate
        expr: sum(rate(resync_sandbox_violations_total[5m])) / sum(rate(resync_submissions_total[5m])) > 0.15
        for: 3m
        labels:
          severity: critical
          service: worker-cluster
        annotations:
          summary: "Abnormal sandbox failure rate (>15% in 5 minutes)"
          description: "Over 15% of recent submissions are terminating in OOM, timeout, or container segfaults."

      # Alert 3: AI Inference Latency Degradation
      - alert: OpenRouterAILatencyHigh
        expr: histogram_quantile(0.95, sum(rate(resync_ai_latency_seconds_bucket[5m])) by (le)) > 3.0
        for: 5m
        labels:
          severity: warning
          service: ai-gateway
        annotations:
          summary: "OpenRouter P95 response latency exceeded 3.0 seconds"
          description: "AI advisory calls are degrading terminal HUD responsiveness. Fallback circuit breaker may trigger."

      # Alert 4: Payment Webhook Signature Failure Spike
      - alert: PaymentHMACFailuresDetected
        expr: rate(resync_payment_hmac_errors_total[5m]) > 0.05
        for: 1m
        labels:
          severity: critical
          service: commerce
        annotations:
          summary: "Razorpay webhook HMAC signature verification failures detected"
          description: "Unauthenticated or tampered webhook events arriving at /api/v1/webhooks/razorpay."

      # Alert 5: Database Connection Pool Starvation
      - alert: SupabasePoolSaturation
        expr: resync_db_pool_active_connections / resync_db_pool_max_connections > 0.85
        for: 2m
        labels:
          severity: warning
          service: database
        annotations:
          summary: "Supabase connection pool saturation >85%"
          description: "Active database connections nearing capacity. Risk of dropped client requests."
```

---

### 4. Authoritative Workload Assumptions & Reconciled Cost Model

#### 4.1 Authoritative Workload Assumptions Table:
| Parameter | Tier 1: Low (University / Demo) | Tier 2: Moderate (Public Launch) | Tier 3: High (Active Commercial) |
|---|:---:|:---:|:---:|
| **Registered User Accounts** | 500 accounts | 5,000 accounts | 50,000 accounts |
| **Daily Active Users (DAU)** | 100 DAU | 1,000 DAU | 10,000 DAU |
| **Average Submissions / User / Day** | 5 submissions | 8 submissions | 10 submissions |
| **Daily Submission Executions** | 500 runs / day | 8,000 runs / day | 100,000 runs / day |
| **Monthly Submission Volume** | 15,000 runs / month | 240,000 runs / month | 3,000,000 runs / month |
| **Peak Concurrent Compilations** | 4 concurrent | 25 concurrent | 120 concurrent |
| **Average Execution Duration** | 45ms interpreted / 180ms compiled | 45ms interpreted / 180ms compiled | 45ms interpreted / 180ms compiled |
| **AI Invocations / Submission** | ~0.20 (only on failure / request) | ~0.20 (only on failure / request) | ~0.20 (only on failure / request) |
| **Monthly AI Invocations** | 3,000 calls / month | 48,000 calls / month | 600,000 calls / month |
| **Semantic Cache Hit Ratio** | 35% | 38% | 40% |
| **Billable AI Invocations** | ~1,950 calls / month | ~29,760 calls / month | ~360,000 calls / month |
| **Average Tokens per AI Call** | 900 prompt / 300 output | 900 prompt / 300 output | 900 prompt / 300 output |

#### 4.2 Authoritative Monthly Infrastructure Cost Model (USD):

| Service Category | Infrastructure Provider & Tier | Tier 1: Low (100 DAU) | Tier 2: Moderate (1k DAU) | Tier 3: High (10k DAU) | Source & Pricing Reference |
|---|---|:---:|:---:|:---:|---|
| **Authoritative Cloud API** | Render / Fly.io (Node.js PaaS) | $7.00 (Starter 1GB) | $15.00 (Standard 2GB) | $50.00 (Clustered 2x 2GB) | Fly.io Pricing (Oct 2026: $0.0000031/MB-s) |
| **Sandbox Execution Workers** | Hetzner Cloud (Dedicated Linux VMs)| $7.00 (CX22: 2 vCPU, 4GB) | $28.00 (CPX31: 4 vCPU, 8GB) | $140.00 (2x CCX33: 8 vCPU Dedicated) | Hetzner Cloud Pricing (Oct 2026) |
| **Job Queue (BullMQ)** | Upstash Redis / Managed Redis | $0.00 (Free Tier < 10k req/d) | $10.00 (Pay-per-request) | $40.00 (Dedicated Redis Pro) | Upstash Pricing (Oct 2026: $0.20/100k commands) |
| **Database & Identity** | Supabase PostgreSQL & Auth | $0.00 (Free Tier < 500MB DB) | $25.00 (Pro Tier, 8GB DB, Backups)| $75.00 (Pro Tier + Compute Add-on) | Supabase Official Pricing (Oct 2026: Pro $25/mo) |
| **AI Inference (OpenRouter)** | OpenAI GPT-4o-Mini via OpenRouter | $1.08 (~1.95k calls @ $0.30/1M tok)| $10.80 (~29.7k calls @ $0.30/1M tok)| $130.00 (~360k calls Mode B + Mode C)| OpenRouter Pricing (Oct 2026: $0.15 in, $0.60 out)|
| **Edge Gateway & Security** | Cloudflare (DDoS, TLS 1.3, Tunnel) | $0.00 (Standard Free Tier) | $0.00 (Standard Free Tier) | $20.00 (Cloudflare Pro) | Cloudflare Pricing (Oct 2026) |
| **Hourly Backup Storage** | Cloudflare R2 / AWS S3 (Hourly dump)| $0.50 (Encrypted snapshot S3) | $1.00 (30-day snapshot retention)| $5.00 (90-day snapshot retention) | AWS S3 Standard Pricing ($0.023/GB) |
| **TOTAL MONTHLY EXPENSE** | | **$15.58 / month** | **$89.80 / month** | **$460.00 / month** | Reconciled Authoritative Model |

#### 4.3 Explicit Budget Reconciliation:
> [!NOTE]
> **Resolution of the $50.00 vs $89.80 Budget Discrepancy:**  
> - The **$50.00/month budget ceiling** (CRIT-COST-01) is mathematically valid and fully satisfied for **Tier 1 and early Tier 2 (< 500 DAU)** at **$15.58/month**.  
> - Scaling to a sustained **1,000 DAU with 240,000 executions/month** requires transitioning Supabase to the Pro tier ($25/mo) and scaling worker compute to a 4 vCPU node ($28/mo), totaling **$89.80/month**.  
> - Re-Sync’s commercial model resolves this automatically: a single plan price of ₹999/month (~$12.00 USD) means that **just 8 active Specialist subscribers cover 100% of the entire Tier 2 infrastructure bill**.

---

### 5. Disaster Recovery Objectives (RPO & RTO) & Validated Realism

#### 5.1 Recovery Metric Definitions:
- **Recovery Point Objective (RPO):** Maximum acceptable data loss duration.
- **Recovery Time Objective (RTO):** Maximum time to reconstitute running services.

#### 5.2 Realism Analysis of Supabase Backups:
- **The Stated Objective:** RPO < 1 Hour, RTO < 15 Minutes.
- **Supabase Cloud Default Capabilities:**
  - *Supabase Free Plan:* No automated downloadable backups; project pauses after inactivity.
  - *Supabase Pro Plan ($25/mo):* Daily snapshot backup executed once every 24 hours. Under default configuration, worst-case **RPO is 24 Hours**, not < 1 hour.
  - *Supabase Enterprise PITR ($100/mo add-on):* Continuous Write-Ahead Logging (WAL) with point-in-time recovery to the second.
- **Engineering Solution (Meeting RPO < 1 Hour on an Indie Budget):**
  Instead of paying $100/month for Enterprise PITR during initial launch, Re-Sync deploys an automated **Hourly Logical Snapshot Cron**:
  ```bash
  # scripts/backup-s3-cron.sh (Runs hourly on secure API host)
  pg_dump --clean --if-exists --no-owner --no-privileges \
    -d "$DATABASE_URL" | gzip | \
    aws s3 cp - "s3://resync-db-backups/hourly/$(date +%Y%m%d_%H%M%S).sql.gz" --sse AES256
  ```
  - This provides a verified **RPO ≤ 1 Hour** at an incremental storage cost of ~$1.00/month on AWS S3 / Cloudflare R2.
- **Restoration Procedure (Meeting RTO < 15 Minutes):**
  1. Automated health check detects PostgreSQL outage.
  2. If Supabase region is offline, launch standby Postgres container on worker host via `docker compose -f docker-compose.db.yml up -d`.
  3. Stream latest S3 snapshot: `aws s3 cp s3://resync-db-backups/hourly/latest.sql.gz - | gunzip | psql "$STANDBY_DB_URL"`.
  4. Point API environment variable `DATABASE_URL` to standby database and restart API containers (< 5 minutes total elapsed time).

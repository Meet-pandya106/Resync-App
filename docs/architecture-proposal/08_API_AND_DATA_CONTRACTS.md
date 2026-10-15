# RE-SYNC — API & DATA CONTRACT SPECIFICATION
## Document 08: OpenAPI Schemas, Job State Machines & Service Interfaces

**Document ID:** `DOC-RESYNC-ARCH-08`  
**Classification:** Interface & API Contract Specification  
**Authors:** Principal Software Architect, Backend Systems Engineer  
**Date:** October 14, 2026  
**Status:** Architecture Specification  
**Target Repository:** `c:\Resync-App`  

---

### 1. Job Execution State Machine

Every submission flows through a deterministic, auditable state machine:

```mermaid
stateDiagram-v2
    [*] --> QUEUED: POST /api/v1/submissions
    QUEUED --> COMPILING: Worker Claims Job (Compiled Languages)
    QUEUED --> RUNNING: Worker Claims Job (Interpreted Languages)
    
    COMPILING --> COMPILATION_ERROR: Compiler Exits Non-Zero / Times Out
    COMPILING --> RUNNING: Binary Built Successfully
    
    RUNNING --> EVALUATING: Process Exits (Captured stdout/stderr)
    RUNNING --> TIME_LIMIT_EXCEEDED: Wall-Clock Watchdog Triggers (>5s)
    RUNNING --> MEMORY_LIMIT_EXCEEDED: cgroups OOM Killer (SIGKILL)
    RUNNING --> RUNTIME_ERROR: Process Crashes (SIGSEGV / Exception)
    RUNNING --> OUTPUT_LIMIT_EXCEEDED: Stdout Exceeds 64KB Limit
    
    EVALUATING --> PASSED: 100% of Hidden & Visible Tests Pass
    EVALUATING --> FAILED_TEST: 1 or More Test Assertions Fail
    
    QUEUED --> CANCELLED: User Cancels / Submits Newer Code
    RUNNING --> INTERNAL_ERROR: Worker Host Failure / Hardware Fault
    
    PASSED --> [*]
    FAILED_TEST --> [*]
    COMPILATION_ERROR --> [*]
    RUNTIME_ERROR --> [*]
    TIME_LIMIT_EXCEEDED --> [*]
    MEMORY_LIMIT_EXCEEDED --> [*]
    OUTPUT_LIMIT_EXCEEDED --> [*]
    INTERNAL_ERROR --> [*]
    CANCELLED --> [*]
```

---

### 2. Public Client REST API Specifications (OpenAPI 3.1.0)

#### 2.1 Submit Code for Evaluation
- **Endpoint:** `POST /api/v1/submissions`
- **Authentication:** `Authorization: Bearer <supabase_jwt>` (Required)
- **Rate Limit:** 10 requests / minute per user; 60 requests / hour.
- **Request Body (`application/json`):**
```json
{
  "challenge_id": "py-sanitizer",
  "language_id": "python",
  "source_code": "def process_packet(raw_pkt):\n    if not isinstance(raw_pkt, dict):\n        return None\n    return {'user_id': raw_pkt.get('user_id', '').replace('<', '').replace('>', '')}"
}
```
- **Validation Rules:**
  - `challenge_id`: Required string matching an active challenge slug.
  - `language_id`: Must match supported launch set (`python`, `javascript`, `c`, `cpp`, `java`; `go` deferred to Phase 2).
  - `source_code`: UTF-8 string, minimum 10 bytes, maximum 65,536 bytes (64 KB).
- **Response (`202 Accepted`):**
```json
{
  "submission_id": "sub_a81f9b30c4e1",
  "challenge_id": "py-sanitizer",
  "language_id": "python",
  "status": "QUEUED",
  "created_at": "2026-10-14T20:30:00.000Z",
  "estimated_wait_ms": 250
}
```

---

#### 2.2 Retrieve Submission Status & Test Results
- **Endpoint:** `GET /api/v1/submissions/{submission_id}`
- **Authentication:** `Authorization: Bearer <supabase_jwt>` (Must match submission owner)
- **Response (`200 OK` — Completed with Test Failures):**
```json
{
  "submission_id": "sub_a81f9b30c4e1",
  "challenge_id": "py-sanitizer",
  "language_id": "python",
  "status": "FAILED_TEST",
  "execution_metrics": {
    "duration_ms": 42,
    "cpu_time_ms": 18,
    "peak_memory_bytes": 16777216
  },
  "test_summary": {
    "total_tests": 4,
    "passed_tests": 3,
    "failed_tests": 1,
    "exploit_rate": 35.0
  },
  "visible_test_results": [
    {
      "test_index": 1,
      "name": "Standard Payload Validation",
      "status": "PASSED",
      "duration_ms": 4
    },
    {
      "test_index": 2,
      "name": "Cross-Site Scripting Tag Filter",
      "status": "FAILED",
      "input_summary": "payload.user_id = '<script>alert(1)</script>operator'",
      "expected": "scriptalert(1)/scriptoperator",
      "actual": "<script>alert(1)</script>operator",
      "duration_ms": 5
    }
  ],
  "hidden_test_count": 2,
  "hidden_tests_passed": 1,
  "ai_advice_available": true
}
```

---

#### 2.3 Request AI Diagnostic Feedback (`POST /api/v1/submissions/{id}/ai-diagnose`)
- **Endpoint:** `POST /api/v1/submissions/{submission_id}/ai-diagnose`
- **Authentication:** `Authorization: Bearer <supabase_jwt>` (Must match submission owner)
- **Rate Limit:** 1 request every 10 seconds; max 20/day (Free) or 150/day (Specialist).
- **Response (`200 OK`):**
```json
{
  "submission_id": "sub_a81f9b30c4e1",
  "summary": "Input sanitization omitted angle brackets (< >).",
  "diagnosis": "Your code validates that payload is a dictionary and checks the timestamp, but user_id is returned raw without stripping HTML tags.",
  "threat_analysis": "CWE-79: Improper Neutralization of Input During Web Page Generation (Stored Cross-Site Scripting).",
  "socratic_hints": [
    "Notice that test #2 specifically delivers HTML tag delimiters (< and >).",
    "Consider how Python strings can remove or replace unwanted characters without altering other text.",
    "Look into str.replace() or a regular expression replacement pattern."
  ]
}
```

---

#### 2.4 Create Checkout Order (`POST /api/v1/orders`)
- **Endpoint:** `POST /api/v1/orders`
- **Authentication:** `Authorization: Bearer <supabase_jwt>`
- **Request Body:**
```json
{
  "plan_id": "specialist_monthly"
}
```
- **Response (`200 OK`):**
```json
{
  "order_id": "order_OG94829104",
  "amount": 99900,
  "currency": "INR",
  "key_id": "rzp_test_MOCK_KEY_ID",
  "plan_name": "Specialist Clearance Plan Subscription"
}
```

---

#### 2.5 Verify Payment Signature (`POST /api/v1/payments/verify`)
- **Endpoint:** `POST /api/v1/payments/verify`
- **Authentication:** `Authorization: Bearer <supabase_jwt>`
- **Request Body:**
```json
{
  "razorpay_order_id": "order_OG94829104",
  "razorpay_payment_id": "pay_PH84729102",
  "razorpay_signature": "4a5e6f...[hex_signature]"
}
```
- **Response (`200 OK`):**
```json
{
  "success": true,
  "plan_id": "specialist_monthly",
  "clearance": "SPECIALIST",
  "expires_at": "2026-11-13T20:30:00.000Z",
  "message": "Payment verified and specialist clearance unlocked."
}
```

---

#### 2.6 Account Erasure (`DELETE /api/v1/account`)
- **Endpoint:** `DELETE /api/v1/account`
- **Authentication:** `Authorization: Bearer <supabase_jwt>`
- **Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Account, profiles, and active entitlements purged from system."
}
```

---

### 3. Internal Sandbox Worker Dispatcher Protocol

These endpoints run on a private VPC and are **completely inaccessible from the public internet**:

#### 3.1 Claim Next Execution Job
- **Endpoint:** `POST /internal/v1/jobs/claim`
- **Authentication:** `X-Worker-Token: <internal_hmac_secret>`
- **Response (`200 OK`):**
```json
{
  "job_id": "job_948a72b0",
  "submission_id": "sub_a81f9b30c4e1",
  "language_id": "python",
  "runtime_image": "resync-runtime-python:3.12",
  "source_files": [
    { "name": "solution.py", "content": "def process_packet(raw_pkt): ..." }
  ],
  "test_harness": {
    "harness_script": "import solution, json, sys\n# test runner logic..."
  },
  "resource_limits": {
    "cpu_quota_ms": 100,
    "memory_mb": 256,
    "timeout_ms": 5000,
    "pids_max": 64
  }
}
```

#### 3.2 Report Job Completion
- **Endpoint:** `POST /internal/v1/jobs/{job_id}/complete`
- **Authentication:** `X-Worker-Token: <internal_hmac_secret>`
- **Request Body:**
```json
{
  "exit_code": 0,
  "stdout": "{\"passed\":3,\"failed\":1,\"results\":[...]}",
  "stderr": "",
  "duration_ms": 42,
  "peak_memory_bytes": 16777216,
  "status": "EVALUATING"
}
```

---

### 4. Standard Error Structure (RFC 7807)

All non-2xx responses follow the RFC 7807 Problem Details specification:

```json
{
  "type": "https://errors.resync.app/auth/unauthorized",
  "title": "Authentication Required",
  "status": 401,
  "detail": "Bearer token is missing, expired, or cryptographically invalid.",
  "instance": "/api/v1/submissions/sub_123/ai-diagnose",
  "code": "AUTH_TOKEN_INVALID"
}
```

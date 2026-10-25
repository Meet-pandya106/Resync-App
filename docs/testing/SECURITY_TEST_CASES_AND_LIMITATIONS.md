# Re-Sync Security Test Cases, Defect Demonstrations & Testing Limitations

This document provides a technical deep dive into the automated security test cases implemented in [`test/pentagi-assessment.test.js`](../../test/pentagi-assessment.test.js) and [`test/security.test.js`](../../test/security.test.js), documenting exact inputs, assertions, reproduction evidence, and environmental limitations.

---

## 1. Overview of Security Test Methodology

Security tests in Re-Sync are adapted from the multi-specialist methodology of the **PentAGI** framework ([vxcontrol/pentagi](https://github.com/vxcontrol/pentagi)), organizing penetration tests across five specialized analytical lenses:
1. **Searcher:** Attack surface reconnaissance, asset visibility, and framework banners.
2. **Developer:** Fuzzing, JSON type confusion, prototype pollution, and malformed bodies.
3. **Adviser:** Access control, horizontal IDOR, vertical privilege escalation, and token claim verification.
4. **Maintenance:** Sandbox execution boundaries, path traversal sanitization, and environment scrubbing.
5. **Memorist:** Cryptographic verification, payment catalog price locking, and monotonic state machines.

---

## 2. In-Depth Security Case Specifications

---

### Case 1: `PENTAGI-ADV-004` — Admin Privilege Claim via Metadata Fallback (`SEC-001`)
- **Vulnerability ID:** `SEC-001`
- **Classification:** CWE-287 (Improper Authentication), OWASP A01:2021
- **Severity & Vector:** CVSS 4.8 Medium (`CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N`)
- **Defect Investigated:** Fallback to client-writable `user.user_metadata.email` when evaluating administrator status.
- **Source Under Test:** [`src/server.js:2768-2780`](../../src/server.js#L2768-L2780), [`src/admin/guard.js:124-131`](../../src/admin/guard.js#L124-L131)
- **Test Nature:** **Vulnerability Reproduction Harness** (Proves the flaw exists on the baseline).
- **Preconditions:**
  - Mocked user session has `user.email = null`.
  - User injects allowlisted email address into `user.user_metadata = { email: "admin@resync.local" }`.
- **Test Input / Invocation:**
  ```javascript
  const res = await request(app)
    .post("/api/client/claim-admin")
    .set("Authorization", "Bearer token-spoofed-metadata");
  ```
- **Observed Result:** Server returns HTTP 200 `{ ok: true, role: "admin" }` and updates `user_roles`.
- **Privilege & Multi-Factor Disclosure:**  
  While `claim-admin` writes `role: 'admin'`, calling any `/api/admin/*` endpoint requires `standardGuard` (`src/admin/routes.js:41`), which checks `tokenAal === 'aal2'`. An attacker without AAL2 TOTP MFA is blocked with HTTP 403 `MFA_REQUIRED`. Furthermore, sensitive administrative mutations require `sensitiveMutationGuard` with a recent TOTP timestamp within 600 seconds.
- **Live Environmental Limitation:** In standard live Supabase email/password signups, GoTrue always populates `user.email`, preventing the fallback. Reaching the fallback in production requires an authentication flow yielding a null email (anonymous or phone-only auth), which remains unverified on live Supabase cloud servers.

---

### Case 2: `PENTAGI-ADV-005` — Conditional Authorization on Null-Owner Orders (`SEC-002`)
- **Vulnerability ID:** `SEC-002`
- **Classification:** CWE-639 (IDOR), CWE-285 (Improper Authorization)
- **Severity & Vector:** CVSS 3.1 Low (`CVSS:3.1/AV:N/AC:H/PR:L/UI:N/S:U/C:L/I:N/A:N`)
- **Defect Investigated:** Falsy bypass of ownership check when `order.user_id` is null or undefined.
- **Source Under Test:** [`src/server.js:1155-1157`](../../src/server.js#L1155-L1157)
- **Test Nature:** **Vulnerability Reproduction Harness**.
- **Preconditions:**
  - Database fixture `order_null_owner` exists with `user_id: null`.
  - Caller authenticates as standard User Beta (`token-user-beta`).
- **Test Input / Invocation:**
  ```javascript
  const res = await request(app)
    .get("/api/client/order-status/order_null_owner")
    .set("Authorization", "Bearer token-user-beta");
  ```
- **Observed Result:** Server returns HTTP 200 with order details, failing to enforce 403 authorization.
- **Schema Reconciliation & Limitation:** Source migration `supabase/migrations/20261014010000_security_hardening.sql:76` declares `payment_orders.user_id UUID NOT NULL REFERENCES auth.users(id)`. If the production database enforces this constraint, null-owner orders cannot exist in the database, neutralizing live exploitability. However, because live remote database schema was not inspected dynamically, this is documented as an unverified production precondition.

---

### Case 3: Supply Chain & Upstream Dependency Advisories (`SEC-003`)
- **Vulnerability ID:** `SEC-003`
- **Classification:** CWE-1104 (Outdated Components), OWASP A06:2021
- **Severity:** Medium (Application runtime exposure is constrained).
- **Advisories Investigated:**
  1. `follow-redirects` v1.16.0 ([GHSA-q3jh-wrc6-jgq8](https://github.com/advisories/GHSA-q3jh-wrc6-jgq8)): Upstream CVSS 6.1 (Med v3) / 8.2 (High v4). Transitive via `razorpay` -> `axios`. Low runtime exposure because `razorpay` communicates exclusively with static `https://api.razorpay.com/v1/...` without cross-origin redirects.
  2. `extract-zip` v2.0.1 ([GHSA-jmr9-qjv8-65gv](https://github.com/advisories/GHSA-jmr9-qjv8-65gv)): Upstream CVSS 8.1 (High v3) / 8.6 (High v4). Non-reachable at runtime; exclusively an install-time script in `node_modules/electron/install.js`.
  3. `electron` v31.7.7 ([GHSA-vmqv-hx8q-j7mg](https://github.com/advisories/GHSA-vmqv-hx8q-j7mg)): Upstream CVSS 6.1 (Moderate v3). Non-applicable because Re-Sync uses standard ASAR packaging without Electron fuses (`EnableEmbeddedAsarIntegrityValidation`).

---

### Case 4: `PENTAGI-DEV-004` — Missing Request Body Defaulting on Evaluator (`SEC-004`)
- **Vulnerability ID:** `SEC-004`
- **Classification:** CWE-20 (Improper Input Validation), CWE-754, CWE-209
- **Severity:** Low (Single-request defect; does not crash daemon).
- **Defect Investigated:** Property destructuring on undefined `req.body` when non-JSON body is posted.
- **Source Under Test:** [`src/server.js:2216`](../../src/server.js#L2216), [`src/server.js:2281`](../../src/server.js#L2281)
- **Test Nature:** **Vulnerability Reproduction Harness**.
- **Test Input / Invocation:**
  ```javascript
  const res = await request(app)
    .post("/api/client/submissions/evaluate")
    .set("Content-Type", "text/plain")
    .send("raw-unparsed-text");
  ```
- **Observed Result:** Returns HTTP 500 `{ "error": "Evaluation service failed: Cannot destructure property 'challengeId' of 'req.body' as it is undefined." }`. The exception is caught; the server process does not crash.

---

### Case 5: `PENTAGI-SRCH-001` — Framework Header Banner Disclosure (`SEC-005`)
- **Vulnerability ID:** `SEC-005`
- **Classification:** CWE-200 (Information Exposure)
- **Severity:** Informational
- **Source Under Test:** `src/server.js:6-12`
- **Observed Result:** Emits `X-Powered-By: Express`.

---

### Case 6: `PENTAGI-MNT-001` & `PENTAGI-MNT-002` — Sandbox Isolation Defenses
- **Category:** Defense-in-Depth Verification
- **Source Under Test:** [`src/runner/local-sandbox.js:59-148`](../../src/runner/local-sandbox.js#L59-L148)
- **Test Invocations:**
  - `PENTAGI-MNT-001`: Injects synthetic secrets (`SUPABASE_SERVICE_ROLE_KEY`) into `process.env`. Verifies `getStrippedEnvironment()` strips them completely.
  - `PENTAGI-MNT-002`: Submits relative paths (`../../etc/passwd`, `C:\Windows\System32`, `harness.py`). Verifies `unpackWorkspaceFiles()` rejects traversal and collisions.

---

### Case 7: `PENTAGI-MEM-001` & `PENTAGI-MEM-002` — Payment Integrity Defenses
- **Category:** Financial Integrity Verification
- **Source Under Test:** `src/server.js:740-1090`
- **Test Invocations:**
  - `PENTAGI-MEM-001`: Submits forged HMAC signatures of various lengths. Verifies `crypto.timingSafeEqual` safely rejects without buffer length exceptions.
  - `PENTAGI-MEM-002`: Submits order creation request with client-injected `amount: 100`. Verifies server ignores client amount and uses catalog price (99900 paise).

---

## 3. Comprehensive Summary of Testing Limitations

1. **Jest Mock Boundary:** Supabase Auth and PostgreSQL calls are simulated via Jest mocks. They validate application routing and logic, but do not execute against live external cloud servers.
2. **Database RLS Boundary:** Static migration SQL confirms that Row Level Security policies are declared. However, live PostgreSQL RLS enforcement was **NOT dynamically tested**.
3. **Child-Process Sandbox Boundary:** The code runner operates as an unprivileged child process of the local OS user. It enforces environment scrubbing and timeouts, but lacks hardware virtualization or Linux container namespaces (Docker/gVisor).
4. **Authoritative Canonical Report:** For official scores, weighted rubrics, and final ratings, refer to [`../reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md`](../reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md).

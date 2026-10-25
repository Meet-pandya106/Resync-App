# Re-Sync Comprehensive Test Strategy & QA Methodology

This document outlines the testing strategy, persona model, testing tiers, mocking boundaries, and exit criteria for the Re-Sync software engineering simulation platform.

---

## 1. Testing Objectives & Quality Philosophy

The primary quality assurance goals of Re-Sync are:
1. **Grading Integrity:** Ensure the evaluation engine scores student code accurately across all 5 programming languages with zero false positives or false negatives.
2. **Fail-Closed Access Control:** Ensure unauthenticated or unauthorized users cannot access paid scenarios, administrative telemetry, or other users' payment records.
3. **Execution Containment:** Ensure user-submitted code cannot access cloud credentials, escape ephemeral workspace directories, or crash the backend daemon.
4. **Financial Consistency:** Ensure payment amounts cannot be manipulated, and webhook callbacks are processed idempotently without race conditions.
5. **Academic Verifiability:** Provide reproducible, automated test suites that can be independently executed during university evaluation and viva examination.

---

## 2. Testing Pyramid & Test Levels

```mermaid
flowchart TD
    subgraph TestPyramid["Re-Sync Testing Pyramid"]
        E2E["Release & ASAR Packaging Tests\n(scripts/verify-release-artifact.js)"]
        SecSuite["Security & Reproduction Tests\n(test/pentagi-assessment.test.js & test/security.test.js)"]
        IntegSuite["API & Integration Tests\n(Supertest: payment, auth, admin, chatbot)"]
        UnitSuite["Unit & Evaluator Tests\n(Jest: runner, local-sandbox, rubric, validators)"]
    end

    UnitSuite --> IntegSuite
    IntegSuite --> SecSuite
    SecSuite --> E2E
```

### 2.1 Level 1: Unit & Component Testing
- **Target:** Individual helper functions, validators, telemetry ring buffers, and evaluation diffing routines.
- **Tools:** Jest assertions, in-memory data structures.
- **Examples:** `test/runner.test.js`, `test/evaluator.test.js`, `test/admin-governance.test.js`.

### 2.2 Level 2: API & Integration Testing
- **Target:** Express routing pipelines, request body parsing, rate limiting, and database interactions.
- **Tools:** Supertest on ephemeral HTTP ports.
- **Examples:** `test/api-evaluate.test.js`, `test/payment-lifecycle.test.js`, `test/admin-api.test.js`.

### 2.3 Level 3: Security & Anomaly Injection Testing
- **Target:** Boundary fuzzing, prototype pollution, parameter type confusion, vertical privilege escalation, and IDOR access control.
- **Tools:** Dedicated security test suites adapting PentAGI analytical lenses.
- **Examples:** `test/pentagi-assessment.test.js`, `test/security.test.js`.

### 2.4 Level 4: Artifact & Packaging Verification
- **Target:** Packaged Electron distribution artifacts (`release/win-unpacked/resources/app.asar`).
- **Tools:** Standalone Node.js audit scripts (`scripts/verify-release-artifact.js`, `scripts/validate-catalog.js`).

---

## 3. Four-Persona Testing Model

Security and authorization test suites operate against a formal four-persona model:

| Persona Name | Identity / Token | Assigned Role | Authenticator Level | Simulated Capability / Role |
| :--- | :--- | :--- | :---: | :--- |
| **User Alpha** | `token-user-alpha` | `specialist` | `aal1` | Legitimate paid subscriber; owns order `order_user_a`. |
| **User Beta** | `token-user-beta` | `user` | `aal1` | Standard free-tier user; used for horizontal IDOR probes. |
| **Attacker Spoof** | `token-spoofed-metadata` | `user` | `aal1` | Malicious actor attempting client metadata injection in role claims. |
| **Admin Master** | `token-admin-master` | `admin` | `aal2` | Legitimate operator with TOTP second factor active. |

---

## 4. Mocking Strategy & Environmental Boundaries

### 4.1 What Is Mocked in Automated Tests
- **Supabase GoTrue Auth:** JWT decoding and user profile lookup are mocked in-memory in Jest suites.
- **Supabase PostgreSQL Client:** Table queries (`.from('payment_orders').select(...)`) return predetermined fixture objects.
- **Razorpay API Calls:** Network calls to `api.razorpay.com` are intercepted using Jest mocks or Supertest stubs.
- **OpenRouter LLM API:** LLM inference responses are mocked with structured Socratic replies.

### 4.2 Evidentiary Boundary Disclosures
- **Application-Layer Validation:** Tests prove that Express middleware, controllers, and authorization logic execute correctly according to specification.
- **Live Cloud Boundary:** Tests **do not prove** that remote Supabase GoTrue servers reject malformed metadata in live signups, nor that remote PostgreSQL instances enforce Row Level Security under live network traffic.

---

## 5. Distinction: Reproduction Tests vs. Regression Tests

To maintain scientific accuracy in QA documentation:
- **Reproduction Tests:** Tests designed to demonstrate that a vulnerability exists on an unpatched baseline (e.g. `test/pentagi-assessment.test.js` tests `PENTAGI-ADV-004` and `PENTAGI-ADV-005`). Passing these tests confirms the bug was successfully reproduced in the test harness.
- **Regression Tests:** Tests designed to verify that an applied fix prevents a previously identified flaw (e.g. `test/security.test.js` tests `SEC-VULN-003` and `SEC-VULN-008`). Passing these tests confirms the control is functioning.

---

## 6. Exit Criteria & Master Baseline Verification

A release or milestone is approved for academic evaluation when:
1. All **28 test suites** pass with a **100% pass rate** (545/545 tests).
2. The dedicated security suite (`test/pentagi-assessment.test.js`) passes all 16 assertions.
3. Challenge catalog verification (`scripts/validate-catalog.js`) validates all 24 codebases.
4. Release packaging verification (`scripts/verify-release-artifact.js`) confirms zero secret leaks.
5. All open vulnerabilities are documented with precise CVSS vectors and proposed remediations.

# Re-Sync Automated Test Catalog & Suite Directory

This catalog provides an exhaustive inventory of all **28 automated Jest test suites** and **545 passing tests** comprising Re-Sync's master operational test baseline.

---

## 1. Master Suite Distribution by Functional Area

```mermaid
pie title 545 Passing Tests Distributed by Subsystem
    "Administrative Subsystem (8 Suites)" : 162
    "Security & Hardening (3 Suites)" : 83
    "AI Advisor & Socratic Policy (5 Suites)" : 98
    "Evaluation Engine & Grading (3 Suites)" : 68
    "CodeSpace Runner & Sandboxing (2 Suites)" : 42
    "Payments, Billing & Webhooks (3 Suites)" : 48
    "Challenge Catalog & Packages (2 Suites)" : 32
    "Master Verification & Integrity (2 Suites)" : 12
```

---

## 2. Comprehensive Inventory of All 28 Test Suites

### Group A: Security, PentAGI & Hardening (3 Suites)

#### 1. `test/pentagi-assessment.test.js`
- **Category:** Security Reproduction & Boundary Probing
- **Scope:** 16 targeted security tests adapting PentAGI's 5 specialist analytical lenses.
- **Key Behaviors:** Evaluates header banner exposure (Searcher), JSON type confusion and unparsed body 500 error (Developer), horizontal IDOR and admin metadata bypass (Adviser), environment scrubbing and path traversal (Maintenance), HMAC timing resistance and catalog pricing (Memorist).
- **Mocks Used:** Supabase GoTrue Auth, Supabase DB, Razorpay API.
- **Related Source:** `src/server.js`, `src/admin/guard.js`, `src/runner/local-sandbox.js`.
- **Establishes:** Flaws SEC-001 through SEC-005 exist on baseline commit `a02c1f9a`.
- **Does Not Establish:** Live exploitability on remote Supabase cloud instances.

#### 2. `test/security.test.js`
- **Category:** Security Regression & Repository Hardening
- **Scope:** 39 tests covering credential exposure, price manipulation, HMAC verification, clickjacking headers, entitlement gating, and repository hygiene.
- **Key Behaviors:** Verifies `README.md` and `SECURITY.md` presence, `.gitignore` exclusions, Razorpay INR catalog enforcement, and AAL2 step-up rejection of AAL1 tokens.
- **Related Source:** `src/server.js`, `preload.js`, `main.js`.
- **Establishes:** Regression protection for patched endpoints and infrastructure.

#### 3. `test/production-hardening.test.js`
- **Category:** Production Readiness & Configuration Guarding
- **Scope:** 26 tests verifying production environment variable requirements, crash reporter local fallback, and strict CORS policies.
- **Related Source:** `src/server.js`, `main.js`.

---

### Group B: Administrative Governance & Telemetry (8 Suites)

#### 4. `test/admin-api.test.js`
- **Category:** API Integration
- **Scope:** Tests `/api/admin/metrics`, `/api/admin/users`, and `/api/admin/telemetry`.
- **Key Behaviors:** Verifies that unauthenticated or standard user tokens receive HTTP 401/403.
- **Related Source:** `src/admin/routes.js`.

#### 5. `test/admin-authz.test.js`
- **Category:** Authorization Logic
- **Scope:** Rigorous validation of `standardGuard` vs `sensitiveMutationGuard`.
- **Key Behaviors:** Validates that AAL1 admin sessions fail with `MFA_REQUIRED`.

#### 6. `test/admin-contract.test.js`
- **Category:** Contract Testing
- **Scope:** Validates API response shapes for administrative endpoints against specifications.

#### 7. `test/admin-governance.test.js`
- **Category:** Governance & Compliance
- **Scope:** Validates administrative audit log immutability and reason tracking.
- **Related Source:** `src/admin/guard.js`, `supabase/migrations/20261017010000_admin_hardening_governance.sql`.

#### 8. `test/admin-matrix-consistency.test.js`
- **Category:** Test Traceability Verification
- **Scope:** 4 tests parsing `docs/admin/ADMIN_SECURITY_MATRIX.md`.
- **Key Behaviors:** Verifies threats T0 through T22 have resolvable test references in the codebase.

#### 9. `test/admin-route-inventory.test.js`
- **Category:** Route Coverage
- **Scope:** Confirms every mounted administrative route is covered by automated security guards.

#### 10. `test/admin-security.test.js`
- **Category:** Threat Matrix Validation
- **Scope:** Validates countermeasures against privilege escalation and token tampering.

#### 11. `test/admin-telemetry.test.js`
- **Category:** Telemetry & Diagnostics
- **Scope:** Validates in-memory ring-buffer bounds, latency tracking, and error counter resets.
- **Related Source:** `src/admin/telemetry.js`.

---

### Group C: Evaluation Engine & Scoring (3 Suites)

#### 12. `test/evaluator.test.js`
- **Category:** Unit & Scoring
- **Scope:** Calibrated 100-point rubric calculation across functionality, performance, memory, lint, and complexity.
- **Related Source:** `src/evaluator/evaluation-engine.js`.

#### 13. `test/evaluator-integrity.test.js`
- **Category:** Anti-False Success
- **Scope:** Tests `semanticDeepEqual` against malformed outputs, infinite loops, and truncated buffers.

#### 14. `test/api-evaluate.test.js`
- **Category:** API Integration
- **Scope:** POST `/api/client/submissions/evaluate` validation, body checks, and rate limiting.

---

### Group D: CodeSpace Runner & Sandbox Execution (2 Suites)

#### 15. `test/runner.test.js`
- **Category:** Sandbox Unit
- **Scope:** Ephemeral workspace creation, path traversal defense, and environment variable stripping.
- **Related Source:** `src/runner/local-sandbox.js`.

#### 16. `test/multi-node-workspace.test.js`
- **Category:** Workspace Consistency
- **Scope:** Multi-file challenges, file count limits (50 files), and 64KB per-file size caps.

---

### Group E: Challenge Catalog & Starters (2 Suites)

#### 17. `test/catalog.test.js`
- **Category:** Catalog Verification
- **Scope:** Loads all 24 challenges across Beginner, Intermediate, Advanced, and Expert tiers.

#### 18. `test/challenge-starters-integrity.test.js`
- **Category:** Integrity
- **Scope:** Verifies that starter files are non-empty and syntax-valid across Python, JS, Java, C, and C++.

---

### Group F: Billing, Payments & Subscriptions (3 Suites)

#### 19. `test/payment-lifecycle.test.js`
- **Category:** Integration
- **Scope:** Order creation, webhook processing, payment verification, and monotonic state guarding.
- **Related Source:** `src/server.js:740-1235`.

#### 20. `test/subscription-lifecycle.test.js`
- **Category:** Lifecycle
- **Scope:** Entitlement expiration (+30 days), renewal events, and access downgrading upon expiry.

#### 21. `test/supabase-native-emails.test.js`
- **Category:** Email Delivery
- **Scope:** Purchase receipt queueing, template population, and recipient name defaulting.
- **Related Source:** `src/services/email-service.js`.

---

### Group G: Architect AI Advisor & Anti-Leak (5 Suites)

#### 22. `test/ai-advisor.test.js`
- **Category:** Service Integration
- **Scope:** OpenRouter integration, structured JSON prompt generation, and error fallbacks.

#### 23. `test/ai-anti-leak.test.js`
- **Category:** Security Guard
- **Scope:** Verifies that direct solution requests ("give me the answer") are intercepted pre-provider.
- **Related Source:** `src/services/architect-policy.js`.

#### 24. `test/architect-chatbot-socratic.test.js`
- **Category:** Conversational Policy
- **Scope:** Validates 4-level progressive Socratic hint delivery.

#### 25. `test/architect-conversational-policy.test.js`
- **Category:** Policy Validation
- **Scope:** Confirms regex interceptors block function signatures and code dumps.

#### 26. `test/tiers-and-chatbot.test.js`
- **Category:** Entitlement Gating
- **Scope:** Ensures AI advisor access conforms to user subscription tier.

---

### Group H: Master Verification & Specs (2 Suites)

#### 27. `test/master-spec.test.js`
- **Category:** Specification Consistency
- **Scope:** Cross-validates system constants, plan amounts (₹999), and supported languages.

#### 28. `test/final-master-verification.test.js`
- **Category:** End-to-End Sanity
- **Scope:** High-level sanity check verifying all subsystems initialize without uncaught exceptions.

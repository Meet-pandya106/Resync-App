# RE-SYNC — PHASED IMPLEMENTATION ROADMAP

**Document ID:** `DOC-RESYNC-RMP-008`  
**Classification:** Strategic Engineering Implementation Plan  
**Author:** Coordinated Senior Engineering Team  
**Date:** October 14, 2026  
**Status:** Architectural Proposal (Halted Before Execution)  

---

## 1. Roadmap Overview & Phasing Strategy

This roadmap details the exact, ordered engineering tasks necessary to transition Re-Sync from its current hybrid state to a secure, commercially viable production product.

```mermaid
flowchart LR
    PhaseA["Phase A<br/>Critical Security Hotfixes<br/>(Immediate)"]
    PhaseB["Phase B<br/>Backend Cloud Decoupling<br/>(Architecture)"]
    PhaseC["Phase C<br/>Payment & Webhook Reliability<br/>(Commerce)"]
    PhaseD["Phase D<br/>Data Governance & Migrations<br/>(Persistence)"]
    PhaseE["Phase E<br/>Live Sandbox & E2E Verification<br/>(Quality Assurance)"]
    PhaseF["Phase F<br/>Code Signing & Auto-Update<br/>(Release Engineering)"]

    PhaseA --> PhaseB --> PhaseC --> PhaseD --> PhaseE --> PhaseF
```

---

## 2. Phase-by-Phase Task Specifications

### Phase A: Critical Security Hotfixes (Immediate Priority)

#### Task A1: Enforce Authentication on Payment Verification Endpoint
- **Priority:** **P0 (Critical)**
- **Problem:** `POST /api/client/verify-payment` accepts `user_id` in request body without requiring a valid Supabase Bearer token, allowing entitlement spoofing.
- **Required Modification:**
  - Mount `requireAuth` middleware on `POST /api/client/verify-payment`.
  - Override `user_id` from body: `const userId = req.user.id;`.
  - Update `src/payment.html` to pass `Authorization: Bearer <token>` in the verification fetch call.
- **Affected Modules:** [`src/server.js:344`](file:///c:/Resync-App/src/server.js#L344), [`src/payment.html:816`](file:///c:/Resync-App/src/payment.html#L816).
- **Security Considerations:** Guarantees that only authenticated users can credit an entitlement and prevents assigning entitlements to third-party accounts.
- **Acceptance Criteria:**
  - Requests to `/api/client/verify-payment` without an `Authorization` header return HTTP 401.
  - Entitlements are strictly inserted with the `user_id` decoded from the verified JWT.
- **Regression Tests:** Add Jest test sending unauthenticated verify request (expect 401) and mismatched `user_id` (expect JWT identity to prevail).
- **Rollback:** Revert `server.js` route definition to previous handler.
- **Estimated Effort:** **2 – 4 Hours** (Assumes existing `requireAuth` middleware is functional).

#### Task A2: Enforce Entitlement Gate on Direct Scenario Load
- **Priority:** **P0 (Critical)**
- **Problem:** Direct URL navigation to `scenario.html?id=c` bypasses the paywall check in `menu.html`.
- **Required Modification:**
  - Add an asynchronous startup check in `src/js/scenario.js`.
  - If `scenarioKey === 'c'`, query `ResyncApi.getApiUrl('/api/client/entitlement')`.
  - If response clearance is not `SPECIALIST`, display notification and redirect immediately to `payment.html?reason=upgrade_required`.
- **Affected Modules:** [`src/js/scenario.js:15-26`](file:///c:/Resync-App/src/js/scenario.js#L15-L26).
- **Security Considerations:** Seals client-side paywall bypass vector.
- **Acceptance Criteria:** Loading `scenario.html?id=c` with a `free` clearance account automatically redirects to `payment.html`.
- **Regression Tests:** Automated browser test validating redirect behavior.
- **Rollback:** Remove check from `scenario.js`.
- **Estimated Effort:** **1 – 2 Hours**.

---

### Phase B: Backend Cloud Decoupling & Secret Isolation

#### Task B1: Extract Backend to Standalone Cloud Service
- **Priority:** **P1 (High / Architectural Blocker)**
- **Problem:** Packaging `src/server.js` inside Electron leaks `SUPABASE_SERVICE_ROLE_KEY` and `RAZORPAY_KEY_SECRET` to end users.
- **Required Modification:**
  - Create a deployment repository / configuration for hosting the Express backend on a managed cloud platform (e.g. Render, Railway, or Fly.io).
  - Configure production environment variables exclusively in the cloud dashboard.
  - Update `src/js/api-client.js` to point to the production HTTPS domain (`https://api.resync.app`) when running in production.
  - Disable `child_process.fork("src/server.js")` in `main.js` for packaged production builds.
- **Affected Modules:** [`main.js:86-128`](file:///c:/Resync-App/main.js#L86-L128), [`src/js/api-client.js:22-26`](file:///c:/Resync-App/src/js/api-client.js#L22-L26), `package.json`.
- **Security Considerations:** Eliminates master database credential exposure in distributed client binaries.
- **Acceptance Criteria:**
  - Desktop installer runs on a clean machine without `.env` and successfully connects to cloud backend over HTTPS.
  - `app.asar` contains zero references to `SUPABASE_SERVICE_ROLE_KEY` or `RAZORPAY_KEY_SECRET`.
- **Regression Tests:** Unpack built `.exe` ASAR archive and scan for secret strings.
- **Rollback:** Re-enable local child process spawning in `main.js`.
- **Estimated Effort:** **4 – 8 Hours** (Assumes cloud account setup is ready).

---

### Phase C: Payment & Webhook Reliability

#### Task C1: Configure Cloud Webhook Ingestion & Idempotency
- **Priority:** **P1 (High)**
- **Problem:** Webhook listener on `localhost` cannot receive Razorpay events; manual verification does not handle payment drops.
- **Required Modification:**
  - Register cloud endpoint `https://api.resync.app/api/client/webhook` on Razorpay Dashboard.
  - Configure `RAZORPAY_WEBHOOK_SECRET` in cloud backend environment.
  - Add database `UNIQUE` constraint on `public.entitlements.razorpay_payment_id`.
  - Ensure webhook event handler processes `payment.captured` idempotently.
- **Affected Modules:** [`src/server.js:127-198`](file:///c:/Resync-App/src/server.js#L127-L198), Supabase Database Schema.
- **Security Considerations:** Guarantees entitlement activation even if client closes modal before redirect.
- **Acceptance Criteria:** Triggering simulated webhook from Razorpay Dashboard activates entitlement in Supabase DB within 3 seconds.
- **Regression Tests:** Unit test simulating duplicate webhook deliveries (must return 200 without creating duplicate rows).
- **Rollback:** Disable webhook URL in Razorpay Dashboard.
- **Estimated Effort:** **3 – 5 Hours**.

#### Task C2: Wire UI Account Deletion to Backend API
- **Priority:** **P2 (Medium)**
- **Problem:** `profile.html` Delete Account button only clears `localStorage`, failing GDPR erasure.
- **Required Modification:**
  - Update `src/profile.html` to execute `DELETE /api/client/account` with Bearer JWT before clearing local data.
- **Affected Modules:** [`src/profile.html:1203-1221`](file:///c:/Resync-App/src/profile.html#L1203-L1221).
- **Acceptance Criteria:** Confirming account deletion deletes user from Supabase `auth.users`, `profiles`, and `entitlements`.
- **Regression Tests:** Integration test verifying user deletion flow.
- **Rollback:** Revert `profile.html` script block.
- **Estimated Effort:** **1 – 2 Hours**.

---

### Phase D: Data Governance & Migrations

#### Task D1: Establish Version-Controlled Database Migrations
- **Priority:** **P2 (Medium)**
- **Problem:** Zero SQL files exist in repository; database schema is undocumented and not reproducible.
- **Required Modification:**
  - Initialize Supabase CLI migrations in `supabase/migrations/`.
  - Write declarative SQL scripts creating `profiles`, `entitlements`, foreign keys, indexes, and explicit Row Level Security (RLS) policies.
- **Affected Modules:** New directory `supabase/migrations/`.
- **Security Considerations:** Guarantees that public anon keys cannot access or tamper with other users' entitlements via PostgREST.
- **Acceptance Criteria:** `supabase db reset` completely reconstructs the required schema and RLS policies from git.
- **Rollback:** Revert git migration files.
- **Estimated Effort:** **3 – 6 Hours**.

---

### Phase E: Live Sandbox & E2E Verification

#### Task E1: End-to-End Test Automation with Live Razorpay Sandbox
- **Priority:** **P2 (Medium)**
- **Problem:** Existing 29 tests rely on mocked Supabase and static string checks.
- **Required Modification:**
  - Author a suite of integration tests that execute orders and verifications against the live Razorpay test sandbox and a Supabase test database.
  - Implement negative test cases (expired card, declined payment, invalid signature, tampered order notes).
- **Affected Modules:** New test file `test/e2e-payments.test.js`.
- **Acceptance Criteria:** 100% of payment edge cases pass in CI with zero unhandled rejections.
- **Estimated Effort:** **6 – 10 Hours**.

---

### Phase F: Distribution & Release Engineering

#### Task F1: Windows Authenticode Code Signing & Auto-Updater
- **Priority:** **P3 (Release Requirement)**
- **Problem:** Packaged installer triggers Windows SmartScreen warnings and lacks auto-update capabilities.
- **Required Modification:**
  - Configure `electron-builder` with an Authenticode Code Signing Certificate (`CSC_LINK` and `CSC_KEY_PASSWORD`).
  - Integrate `electron-updater` in `main.js` to automatically check GitHub Releases on launch.
- **Affected Modules:** [`build/sign.js`](file:///c:/Resync-App/build/sign.js), `package.json`, `main.js`.
- **Acceptance Criteria:** Downloaded installer installs silently without SmartScreen warning and checks for updates.
- **Estimated Effort:** **4 – 8 Hours** (Excludes commercial certificate procurement lead time).

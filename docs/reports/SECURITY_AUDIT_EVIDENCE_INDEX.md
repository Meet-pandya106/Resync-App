# Re-Sync Security Audit Evidence Index & Traceability Matrix

This document provides a structured evidence locator cross-referencing all findings, code locations, test harnesses, database migrations, and advisory records for the Re-Sync forensic security audit.

> [!NOTE]
> **CANONICAL REPORT REFERENCE:**  
> This document serves as an evidence locator and cross-reference index. It does **not** alter, replace, or supersede the official security ratings, CVSS vectors, or findings register documented in the accepted canonical report: [**Forensic Security Assessment & Final Rating Report**](RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md).

---

## 1. Authoritative Finding-to-Evidence Traceability Matrix

| Finding ID | Title & Severity | Source Code Location | Automated Test Harness | Test Evidence Type | Schema / Migration Context |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-001** | Admin Role Claim via Metadata Fallback<br>*(4.8 Medium)* | [`src/server.js:2768-2780`](../../src/server.js#L2768-L2780)<br>[`src/admin/guard.js:124-131`](../../src/admin/guard.js#L124-L131) | `test/pentagi-assessment.test.js`<br>(Test `PENTAGI-ADV-004`) | **Reproduction Test**<br>(Mocked Session) | [`supabase/migrations/20261016000000_admin_panel.sql`](../../supabase/migrations/20261016000000_admin_panel.sql)<br>(Defines `user_roles`) |
| **SEC-002** | Null-Owner Payment Order IDOR Window<br>*(3.1 Low)* | [`src/server.js:1155-1157`](../../src/server.js#L1155-L1157) | `test/pentagi-assessment.test.js`<br>(Test `PENTAGI-ADV-005`) | **Reproduction Test**<br>(Mocked Fixture) | [`supabase/migrations/20261014010000_security_hardening.sql:76`](../../supabase/migrations/20261014010000_security_hardening.sql#L76)<br>(Declares `user_id NOT NULL`) |
| **SEC-003** | Outdated Transitive Dependencies<br>*(Medium)* | [`package.json`](../../package.json)<br>[`package-lock.json`](../../package-lock.json) | `npm audit --json` | **Static Scan & Lockfile Inspection** | Upstream Advisories:<br>[GHSA-q3jh-wrc6-jgq8](https://github.com/advisories/GHSA-q3jh-wrc6-jgq8)<br>[GHSA-jmr9-qjv8-65gv](https://github.com/advisories/GHSA-jmr9-qjv8-65gv)<br>[GHSA-vmqv-hx8q-j7mg](https://github.com/advisories/GHSA-vmqv-hx8q-j7mg) |
| **SEC-004** | Missing Request Body Defaulting<br>*(Low / Robustness)* | [`src/server.js:2216`](../../src/server.js#L2216)<br>[`src/server.js:2281`](../../src/server.js#L2281) | `test/pentagi-assessment.test.js`<br>(Test `PENTAGI-DEV-004`) | **Reproduction Test**<br>(Local Supertest) | Route try/catch catches `TypeError` and returns HTTP 500 without crashing daemon. |
| **SEC-005** | Framework Header Banner Disclosure<br>*(Informational)* | [`src/server.js:6-12`](../../src/server.js#L6-L12) | `test/pentagi-assessment.test.js`<br>(Test `PENTAGI-SRCH-001`) | **Header Inspection**<br>(Local Supertest) | Emits default `X-Powered-By: Express` response header. |

---

## 2. Evidentiary Classification Taxonomy

To prevent ambiguity regarding what has and has not been tested, every evidence source is categorized into one of four distinct evidentiary levels:

```mermaid
flowchart LR
    Level1["Level 1: Static Code & Configuration\n(Lockfiles, Migration SQL, Preload, Headers)"]
    Level2["Level 2: Mocked Application-Layer Tests\n(Jest mocks of Supabase Auth, PostgreSQL, Razorpay)"]
    Level3["Level 3: Local Runtime & Artifact Verification\n(Local child-process sandbox, ASAR release audit)"]
    Level4["Level 4: Live External Cloud Testing\n(Remote Supabase RLS, Live Razorpay Gateway)"]

    Level1 --> Level2
    Level2 --> Level3
    Level3 -.->|Not Dynamically Executed| Level4
```

### 2.1 Level 1: Static Code & Configuration Inspection
- **Artifacts:** `package.json`, `package-lock.json`, `supabase/migrations/*.sql`, `main.js`, `preload.js`.
- **Verified Facts:**
  - `preload.js` enforces `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
  - `package.json` excludes server files, migrations, and `.env*` from ASAR packaging.
  - `supabase/migrations/20261014010000_security_hardening.sql:76` declares `payment_orders.user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`.

### 2.2 Level 2: Mocked Application-Layer Tests
- **Artifacts:** `test/pentagi-assessment.test.js`, `test/security.test.js`, `test/admin-*.test.js`.
- **Verified Facts:**
  - `PENTAGI-ADV-004` demonstrated that supplying allowlisted email in `user.user_metadata` successfully claims admin when `user.email` is null in the mocked session.
  - `PENTAGI-ADV-005` demonstrated that querying an order with `user_id: null` bypasses the authorization check and returns HTTP 200.
  - `PENTAGI-DEV-004` demonstrated that sending non-JSON body to `/evaluate` triggers HTTP 500.

### 2.3 Level 3: Local Runtime & Artifact Verification
- **Artifacts:** `src/runner/local-sandbox.js`, `release/win-unpacked/resources/app.asar`, `scripts/verify-release-artifact.js`.
- **Verified Facts:**
  - `scripts/verify-release-artifact.js` verified 10/10 checks on `app.asar` (10.10 MB, 1124 files): zero server files, evaluation engines, or `.env` files are included.
  - `src/runner/local-sandbox.js` strips environment variables, checks path traversals, and kills processes after 5000ms.
  - *Limitation:* Executes as local OS user child process; does not provide Linux container namespaces (Docker/gVisor).

### 2.4 Level 4: Live External Cloud Infrastructure
- **Status:** **NOT TESTED DYNAMICALLY**.
- **Scope Not Executed:** Live remote Supabase PostgreSQL Row Level Security enforcement, live Razorpay banking transactions, and live upstream LLM infrastructure.

# RE-SYNC — SECURITY AUDIT & THREAT MODEL SPECIFICATION

**Document ID:** `DOC-RESYNC-SEC-004`  
**Classification:** Defensive Security Assessment & Threat Model  
**Author:** Coordinated Senior Engineering Team  
**Date:** October 14, 2026  
**Status:** Complete & Verified Against Codebase  

---

## 1. Threat Modeling Framework

### 1.1 Protected Assets & Data Classifications

| Asset | Classification | Description & Storage Location | Security Objective |
|---|---|---|---|
| **Supabase Service Role Key** | **Restricted / Secret** | Defined in `.env` / server memory (`src/server.js:44`) | Must NEVER be exposed to clients; bypasses PostgreSQL RLS |
| **Razorpay API Secret** | **Restricted / Secret** | Defined in `.env` / server memory (`src/server.js:297`) | Merchant secret used to sign orders & verify payments |
| **Razorpay Webhook Secret** | **Restricted / Secret** | Defined in `.env` / server memory (`src/server.js:132`) | Used to verify HMAC signature on inbound webhooks |
| **User Authentication Tokens** | **Confidential** | `localStorage` (`resync_supabase_session`) | Bearer JWTs granting access to user profile and entitlements |
| **Entitlement Records** | **Confidential / Commercial** | Supabase table `public.entitlements` | Authoritative record of paid access to premium scenarios |
| **User Profile & Cloud Progress** | **Internal / Private** | Supabase table `public.profiles` & `raw_user_meta_data` | User stats, completed nodes, and configuration |
| **Scenario Intellectual Property** | **Proprietary** | Static files in `src/js/scenario-data.js` | Graph layout, challenges, exploit heuristics |

### 1.2 Attacker Profiles & Capabilities

1. **Local Desktop Player / Reverse Engineer:** Has full local filesystem and process access on their own machine. Can decompile ASAR packages, inspect `localStorage`, monitor loopback network traffic on `127.0.0.1`, modify memory, and manipulate browser DevTools.
2. **Malicious Authenticated User:** Possesses a valid standard Supabase account. Attempts horizontal privilege escalation (accessing other users' profiles or entitlements) or vertical privilege escalation (granting themselves `admin` role or `SPECIALIST` clearance).
3. **Unauthenticated External Attacker:** Interacts over the internet with public API surfaces: Supabase PostgREST endpoints, Supabase Auth REST API, or public-facing server ports.
4. **Network Man-in-the-Middle (MitM):** Eavesdrops on network communications between client, backend, and external APIs.

---

## 2. Electron Security Analysis

| Control Area | Observed Implementation | Security Assessment | Evidence Reference |
|---|---|---|---|
| **Context Isolation** | `contextIsolation: true` | **Verified Hardened** | [`main.js:159`](file:///c:/Resync-App/main.js#L159) |
| **Node Integration** | `nodeIntegration: false` | **Verified Hardened** | [`main.js:160`](file:///c:/Resync-App/main.js#L160) |
| **Chromium Sandboxing** | `sandbox: true` | **Verified Hardened** | [`main.js:161`](file:///c:/Resync-App/main.js#L161) |
| **Navigation Restrictions** | `will-navigate` blocks non-`file://` | **Verified Hardened** | [`main.js:168-173`](file:///c:/Resync-App/main.js#L168-L173) |
| **Window Creation Guard** | `setWindowOpenHandler` denies all and delegates to external browser | **Verified Hardened** | [`main.js:176-188`](file:///c:/Resync-App/main.js#L176-L188) |
| **IPC Protocol Validation** | `open-external` validates `http:` and `https:` schemes | **Verified Hardened** | [`main.js:215-233`](file:///c:/Resync-App/main.js#L215-L233) |
| **Single Instance Lock** | `app.requestSingleInstanceLock()` prevents instance duplication | **Verified Hardened** | [`main.js:133-146`](file:///c:/Resync-App/main.js#L133-L146) |
| **Local Port Binding** | Express server binds to `127.0.0.1` | **Verified Safe Locally** | [`main.js:63`](file:///c:/Resync-App/main.js#L63), [`server.js:543`](file:///c:/Resync-App/src/server.js#L543) |
| **Crash Reporting** | `crashReporter.start` initialized locally with `uploadToServer: false` | **Verified Safe** | [`main.js:19-25`](file:///c:/Resync-App/main.js#L19-L25) |

---

## 3. Verified Security Controls

The following defense-in-depth controls were inspected in source code and confirmed passing in the automated test suite:

1. **SEC-VULN-001 (Fail-Fast Credential Assertion):** `src/server.js:29-38` verifies that required environment variables are present and not placeholder values, failing startup in production if missing.
2. **SEC-VULN-003 (Server-Side Price Enforcement):** `src/server.js:208-217` maintains an immutable `PLAN_CATALOG` in paise (`INR 99900`). `POST /api/client/create-order` ignores any client-supplied `amount` parameter and uses the catalog price exclusively.
3. **SEC-VULN-008 (Cryptographic Signature Verifier Hardening):** `src/server.js:344-378` and `143-154` implement constant-time HMAC-SHA256 signature verification using `crypto.timingSafeEqual`. Explicit buffer length checks are performed prior to comparison, preventing unhandled length mismatch exceptions.
4. **SEC-VULN-009 (Defensive Header Pipeline):** `src/server.js:72-88` mounts headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection: 1; mode=block`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Content-Security-Policy`.
5. **Content Security Policy on HTML Views:** All 11 HTML views include `<meta http-equiv="Content-Security-Policy">` tags restricting script execution, styles, fonts, frames, and connect destinations to approved origins.
6. **Open Redirect Mitigation:** `src/login.html:618-639` validates the `?redirect=` parameter against a strict `SAFE_PAGES` allowlist, preventing open redirection to arbitrary external websites.

---

## 4. Security Findings & Risk Register

### SEC-FIND-001: Architectural Hazard — Master Cloud Credentials in Packaged Desktop Application
- **Severity:** **CRITICAL**
- **Confidence:** **HIGH (Verified from Source & Architecture)**
- **CWE Identifier:** CWE-798 (Use of Hard-coded Credentials) / CWE-312 (Cleartext Storage of Sensitive Information)
- **OWASP Category:** A07:2021 – Identification and Authentication Failures
- **Affected File:** [`src/server.js:43-52`](file:///c:/Resync-App/src/server.js#L43-L52), [`main.js:86-97`](file:///c:/Resync-App/main.js#L86-L97), [`.github/workflows/release.yml:34-42`](file:///c:/Resync-App/.github/workflows/release.yml#L34-L42)
- **Description:** The Express backend (`server.js`) is spawned locally on the user's desktop as an Electron child process. In order for `server.js` to create orders, verify payments, and record entitlements, it requires `SUPABASE_SERVICE_ROLE_KEY` and `RAZORPAY_KEY_SECRET`. If these credentials are packaged into the application or included in an installer `.env`, an attacker can extract them using standard ASAR unpacking tools (`npx asar extract app.asar .`).
- **Impact:** Compromise of `SUPABASE_SERVICE_ROLE_KEY` grants full administrative access to all tables in the Supabase PostgreSQL database, completely bypassing Row Level Security. Compromise of `RAZORPAY_KEY_SECRET` allows forging payment signatures and accessing merchant data.
- **Prerequisites:** Physical or local access to an installed copy of the desktop application.
- **Remediation:** Decouple `src/server.js` from the Electron bundle. Host `server.js` on a confidential cloud service (e.g. Supabase Edge Functions, Render, Railway, Vercel). The Electron desktop app must only retain public client credentials (`SUPABASE_ANON_KEY`, `RAZORPAY_KEY_ID`).
- **Required Regression Test:** CI workflow static scanner verifying that no service role keys or secrets exist in the desktop installer artifact.

---

### SEC-FIND-002: Missing Authentication & User ID Spoofing in Payment Verification
- **Severity:** **HIGH**
- **Confidence:** **HIGH (Verified in Code)**
- **CWE Identifier:** CWE-284 (Improper Access Control) / CWE-639 (Authorization Bypass Through User-Controlled Key)
- **OWASP Category:** A01:2021 – Broken Access Control
- **Affected File:** [`src/server.js:344-413`](file:///c:/Resync-App/src/server.js#L344-L413)
- **Code Context:**
  ```javascript
  app.post("/api/client/verify-payment", apiRateLimiter, async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, user_id } = req.body;
    // ... HMAC signature check passes ...
    await supabaseAdmin.from("entitlements").insert({ user_id: user_id, ... });
  ```
- **Description:** `POST /api/client/verify-payment` does not mount `requireAuth`. It trusts the `user_id` supplied in the request body. While the HMAC signature is cryptographically verified against Razorpay's secret, Razorpay signatures do not encode the `user_id`. An attacker who possesses a valid payment signature or intercepts their own legitimate checkout verification can supply an arbitrary `user_id`, granting the entitlement to another account. Furthermore, if duplicate payment IDs are not restricted in `insert()`, an attacker can replay a legitimate transaction ID against other user IDs.
- **Impact:** Unauthorized granting of paid entitlements, entitlement assignment manipulation, and lack of accountability.
- **Prerequisites:** A valid payment transaction signature.
- **Remediation:**
  1. Mount `requireAuth` on `POST /api/client/verify-payment` and bind `user_id = req.user.id` from the verified Supabase Bearer JWT.
  2. In `create-order`, store the order-to-user association server-side or verify `notes.user_id` matches the caller.
  3. Ensure a database unique constraint exists on `razorpay_payment_id` to prevent replay attacks.
- **Required Regression Test:** Test sending `POST /api/client/verify-payment` with no Authorization header (must return 401) and sending a JWT for User A while passing `user_id: "user-B"` (must record entitlement for User A).

---

### SEC-FIND-003: Unreachable Webhook Endpoint on Loopback Interface
- **Severity:** **HIGH (Operational Risk)**
- **Confidence:** **HIGH (Verified from Network Topology)**
- **CWE Identifier:** CWE-657 (Violation of Secure Architectural Principles)
- **Affected File:** [`src/server.js:127-198`](file:///c:/Resync-App/src/server.js#L127-L198)
- **Description:** The webhook handler `POST /api/client/webhook` is mounted on an Express instance listening on `127.0.0.1:<PORT>`. Razorpay's payment infrastructure is located on the public internet and cannot route HTTP requests to private loopback addresses without an external reverse proxy (e.g. ngrok or Cloudflare Tunnel).
- **Impact:** Server-to-server webhook events (`payment.captured`, `refund.processed`, `dispute.created`) cannot be delivered. If a user closes the checkout browser window before `verify-payment` runs, their payment is captured by Razorpay, but their entitlement in Re-Sync is never activated.
- **Remediation:** Migrate the webhook handler to a publicly hosted HTTPS endpoint.

---

### SEC-FIND-004: Client-Side Direct Navigation Paywall Bypass
- **Severity:** **MEDIUM**
- **Confidence:** **HIGH (Verified in Code)**
- **CWE Identifier:** CWE-602 (Client-Side Enforcement of Server-Side Security)
- **OWASP Category:** A01:2021 – Broken Access Control
- **Affected File:** [`src/menu.html:866-905`](file:///c:/Resync-App/src/menu.html#L866-L905), [`src/scenario.html:1-50`](file:///c:/Resync-App/src/scenario.html#L1-L50)
- **Description:** Clearance verification occurs strictly within `launchScenario()` in `src/menu.html`. When `scenario.html` loads, it extracts `?id=c` from the URL and directly initializes the C Vortex scenario without checking `/api/client/entitlement`.
- **Impact:** A non-paying user can access paid premium scenarios by navigating directly to `scenario.html?id=c` via DevTools or address bar manipulation.
- **Remediation:** In `src/js/scenario.js`, execute an immediate entitlement verification check on startup. If `scenarioKey === 'c'`, query `/api/client/entitlement` and redirect to `payment.html` if clearance is not `SPECIALIST`.
- **Required Regression Test:** Headless integration test navigating directly to `scenario.html?id=c` without entitlement (must redirect to `payment.html`).

---

### SEC-FIND-005: Broken GDPR Account Deletion Integration in UI
- **Severity:** **MEDIUM**
- **Confidence:** **HIGH (Verified in Code)**
- **CWE Identifier:** CWE-1059 (Incomplete Documentation / Broken Workflow)
- **OWASP Category:** A04:2021 – Insecure Design / Privacy Risk
- **Affected File:** [`src/profile.html:1203-1221`](file:///c:/Resync-App/src/profile.html#L1203-L1221), [`src/server.js:469-486`](file:///c:/Resync-App/src/server.js#L469-L486)
- **Description:** A compliant backend account erasure endpoint (`DELETE /api/client/account`) was implemented in `src/server.js`, but the user interface in `src/profile.html` does not invoke it. When the user clicks "Delete Account", the code merely clears `localStorage` keys and logs out. The user's account, email, profile, and entitlement records remain permanently in Supabase.
- **Impact:** Misleading privacy guarantee; failure to comply with GDPR/data erasure requirements.
- **Remediation:** Update `profile.html` to send an authenticated `DELETE` request to `window.ResyncApi.getApiUrl("/api/client/account")` before clearing `localStorage`.
- **Required Regression Test:** E2E test verifying that clicking "Delete Account" results in a 200 response from `DELETE /api/client/account`.

---

### SEC-FIND-006: Incomplete IPC Channel for Discord Presence Updates
- **Severity:** **LOW**
- **Confidence:** **HIGH (Verified in Code)**
- **Affected File:** [`preload.js:24-29`](file:///c:/Resync-App/preload.js#L24-L29), [`main.js:250-255`](file:///c:/Resync-App/main.js#L250-L255)
- **Description:** `preload.js` exposes `updateDiscordPresence(details, state)` which sends an IPC message `discord-update`. However, `main.js` never registers an `ipcMain.on("discord-update", ...)` handler.
- **Impact:** Any call from the renderer to update Discord status silently drops without effect.
- **Remediation:** Register `ipcMain.on("discord-update", (event, data) => ...)` in `main.js` and call `DiscordRPC.setActivity(data)`.

---

### SEC-FIND-007: Inactive Auth State Change Listener
- **Severity:** **LOW**
- **Confidence:** **HIGH (Verified in Code)**
- **Affected File:** [`src/js/supabase-auth.js:359-375`](file:///c:/Resync-App/src/js/supabase-auth.js#L359-L375)
- **Description:** `supabase-auth.js` contains a listener:
  ```javascript
  if (typeof window !== "undefined" && window.supabaseClient && window.supabaseClient.auth) {
    window.supabaseClient.auth.onAuthStateChange(...)
  ```
  However, `window.supabaseClient` is never initialized anywhere in the application.
- **Impact:** The `onAuthStateChange` block never executes; session state changes (such as remote sign-out) are not automatically detected in the client.
- **Remediation:** Initialize `@supabase/supabase-js` client globally in the renderer or implement polling for token expiration.

---

## 5. Residual Risk Summary

1. **Local Heuristic Code Simulation:** Code executed by players is not compiled or run natively; it is parsed via regex in JavaScript. While this eliminates RCE risk, it creates educational limitations (regex edge cases might accept imperfect code or reject valid alternative solutions).
2. **Supabase Free Tier Inactivity:** Although a 4-day keep-alive ping is implemented in `server.js`, it only executes while the local server is running on an active machine. If no user runs the app for a week, the free Supabase project will pause.

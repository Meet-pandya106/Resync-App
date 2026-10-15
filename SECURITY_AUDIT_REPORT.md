# COMPREHENSIVE APPLICATION SECURITY AUDIT REPORT

**Target Application:** Re-Sync (Interactive Real-Time Coding Simulation Desktop Application)  
**Repository Root:** `c:\Resync-App`  
**Assessment Date:** October 14, 2026  
**Auditor:** Principal Application Security Analyst & Security Auditor  
**Governance Framework:** `AGENTS.md` (Security Audit Policy & Governance Specification)  
**Audit Posture:** Strict Read-Only Assessment (Zero In-Place Code Modifications)

---

## 1. Executive Summary

A comprehensive, evidence-driven security assessment was conducted on the **Re-Sync** codebase. Re-Sync is a desktop application combining an **Electron** front-end framework, **Node.js/Express** microservice backend, **Supabase Auth** client integration, and **Razorpay** payment gateway processing.

The audit identified critical and high-severity security vulnerabilities spanning credential management, payment gateway integrity, client-side authorization fallacies, desktop IPC boundary validation, and software supply chain dependencies.

### Key Finding Highlights:
1. **Critical:** Production/Test payment gateway private secret keys (`RAZORPAY_KEY_SECRET`) are hardcoded directly in the backend server source code (`src/server.js`).
2. **High:** Payment gateway merchant private secrets (Razorpay and PayPal) are requested in the user profile settings and stored insecurely in browser `localStorage` (`src/profile.html`).
3. **High:** Client-controlled payment amounts in `/api/create-order` permit arbitrary price tampering down to $1.00 or arbitrary amounts (`src/server.js`).
4. **High:** Complete client-side payment verification bypass in the UI (`src/payment.html`), where simulated timeouts activate full subscription access without making contact with or receiving validation from any payment gateway.
5. **Medium:** Unvalidated URL scheme handling in Electron's `open-external` IPC handler and unconstrained window opening rules in `main.js`.
6. **Medium:** DOM-based Open Redirect / potential script execution via unsanitized `redirect` URL parameters in `src/login.html`.
7. **Medium:** Unhandled exception in `crypto.timingSafeEqual` due to buffer length mismatch in `/api/verify-payment`, causing 500 server errors and stack leakage.
8. **Supply Chain:** 18 dependency vulnerabilities detected in direct and transitive manifests, including a Critical CVSS 8.2/7.5 path traversal vulnerability in `tar` via `electron-builder`.

---

## 2. Project Architecture & Threat Model

### Architecture Overview
- **Desktop Runtime (Electron v31.0.0):**
  - **Main Process (`main.js`):** Manages window lifecycle, single-instance protocol locking (`resync://`), Discord RPC client, and external URL dispatch.
  - **Preload Script (`preload.js`):** Exposes `resync` API bridge via `contextBridge.exposeInMainWorld`.
  - **Renderer Layer (`src/*.html`, `src/js/*.js`):** Web-based UI including interactive coding simulators, scenario engines, terminal emulators, authentication views, and payment checkout interfaces.
- **Backend Service (`src/server.js`):**
  - Express.js HTTP service listening on port 3000 (or `PORT`).
  - Implements Razorpay order creation (`/api/create-order`) and signature verification (`/api/verify-payment`).
- **Identity & Data Tier (`src/js/supabase-auth.js`):**
  - Interacts directly with remote Supabase project (`uelikouhbyiflbohnyrv.supabase.co`) via REST endpoints for OAuth, email/password, and user metadata storage. Also provides a local mock "Operator" offline profile.

```mermaid
flowchart TD
    User["User / Untrusted Input"]
    Desktop["Electron Renderer Window (WebPreferences: sandbox=true, contextIsolation=true)"]
    Bridge["Preload contextBridge (window.resync)"]
    Main["Electron Main Process (main.js)"]
    OS["Operating System Shell / Browser"]
    Server["Express Payment Server (src/server.js:3000)"]
    Razorpay["Razorpay API (api.razorpay.com)"]
    Supabase["Supabase Cloud Auth & DB (supabase.co)"]

    User -->|DOM / Protocol URI| Desktop
    Desktop -->|IPC open-external| Bridge
    Bridge -->|ipcRenderer.invoke| Main
    Main -->|shell.openExternal (Unvalidated)| OS
    Desktop -->|POST /api/create-order (Arbitrary Price)| Server
    Server -->|Basic Auth (Hardcoded Secrets)| Razorpay
    Desktop -->|Auth REST API / Metadata Sync| Supabase
```

### Threat Model & Trust Boundaries
- **Trust Boundary 1: Client vs. Payment Backend.** The client browser/renderer is untrusted. Price calculation, order fulfillment, and clearance tier assignment must never be delegated to client state.
- **Trust Boundary 2: Renderer vs. Electron Main Process.** The Electron preload context bridge defines the boundary between untrusted web content (HTML/JS) and Node.js OS-level capabilities (`shell.openExternal`).
- **Trust Boundary 3: OS Protocol Handler vs. Main Window.** The `resync://` custom protocol registered on Windows/macOS/Linux accepts raw external inputs from web browsers or external applications.
- **Trust Boundary 4: Client Storage vs. Credentials.** Browser `localStorage` is accessible to any script executing within the document origin. Storing merchant API secret keys in `localStorage` breaches merchant isolation.

---

## 3. Scope and Exclusions

### In Scope
- Core application files: `main.js`, `preload.js`, `package.json`, `package-lock.json`, `.gitignore`.
- Backend server implementation: `src/server.js`.
- Frontend code and assets: `src/js/*.js`, `src/*.html`.
- Build configurations and Electron packaging specs in `package.json`.
- Supply chain manifest audit (`npm audit`).

### Excluded from Live Exploitation
- No destructive requests against `api.razorpay.com` or live payment gateway testing.
- No live attacks against `uelikouhbyiflbohnyrv.supabase.co`.
- No modification of production files or live credential exploitation.

---

## 4. Methodology and Tools Used

1. **Static Analysis & Architecture Review:** Line-by-line manual code audit of all entry points, middleware, IPC handlers, protocol delegates, and data persistence logic.
2. **Data Flow & Taint Tracking:** Tracing untrusted inputs from query strings (`?redirect=`), IPC channels (`open-external`), HTTP request bodies (`req.body.amount`), and custom protocols (`resync://`).
3. **Configuration & Secret Auditing:** Scanning source trees for committed secrets, tokens, credentials, and insecure defaults.
4. **Dependency Vulnerability Assessment:** Offline AST validation and localized `npm audit` execution against dependency trees in `package-lock.json`.

---

## 5. Security Control Coverage Matrix

| Checklist Category | Status | Summary of Evaluation |
|---|---|---|
| **A. Authentication and Identity** | Findings Identified | Supabase Auth implemented; fallback "Operator" mode uses client-generated mock tokens and unverified local sessions. |
| **B. Authorization and Access Control** | Findings Identified | Client-side authorization fallacy: scenarios and tiers are not gated by server-verified subscription tokens. |
| **C. Input Validation and Injection** | Findings Identified | DOM-based open redirect/XSS sink in `login.html`; missing schema validation on Express endpoint bodies. |
| **D. API and Application Logic** | Findings Identified | Arbitrary price tampering in `/api/create-order`; fake payment fulfillment bypass in `payment.html`. |
| **E. Database and Data Security** | Reviewed | Supabase client uses REST API; user state stored in user metadata. Local progress saved in browser `localStorage`. |
| **F. Secrets and Configuration** | Findings Identified | Hardcoded Razorpay Key Secret in `server.js`; merchant secrets stored in client `localStorage` via `profile.html`. |
| **G. Frontend and Browser Security** | Findings Identified | Unvalidated protocol navigation, lack of Content Security Policy (CSP), unvalidated `redirectTarget`. |
| **H. Dependencies & Supply Chain** | Findings Identified | 18 vulnerabilities in dependency tree (including Critical path traversal in `tar` via `electron-builder`). |
| **I. Infrastructure & CI/CD** | Reviewed | `electron-builder` configuration in `package.json` reviewed. No CI/CD workflows currently committed in repo. |
| **J. Logging, Errors, and Privacy** | Findings Identified | Internal exception messages (`err.message`) reflected directly in HTTP 500 error responses in `server.js`. |
| **K. Testing & Security Controls** | Findings Identified | Scenario execution uses static regex checks in `scenario-data.js`. No automated unit tests for API auth or payment verification. |

---

## 6. Detailed Findings Ordered by Severity

```
+---------------------------------------------------------------------------------------+
| CRITICAL FINDINGS                                                                     |
+---------------------------------------------------------------------------------------+
| SEC-VULN-001: Hardcoded Razorpay Secret Key in Backend Source Code                     |
+---------------------------------------------------------------------------------------+
| HIGH FINDINGS                                                                         |
+---------------------------------------------------------------------------------------+
| SEC-VULN-002: Storage of Payment Gateway Private Secrets in Browser LocalStorage       |
| SEC-VULN-003: Client-Controlled Order Amount Permitting Arbitrary Price Tampering    |
| SEC-VULN-004: Client-Side Payment Verification Bypass & Fake Upgrade Fulfillment       |
| SEC-VULN-005: Critical & High Supply Chain Vulnerabilities in Build Dependencies       |
+---------------------------------------------------------------------------------------+
| MEDIUM FINDINGS                                                                       |
+---------------------------------------------------------------------------------------+
| SEC-VULN-006: Unvalidated External URL & Scheme Dispatch in Electron IPC Handler     |
| SEC-VULN-007: DOM-Based Open Redirect & Script Execution in Authentication Gateway    |
| SEC-VULN-008: Server Exception & Information Disclosure in HMAC Signature Verifier    |
+---------------------------------------------------------------------------------------+
| LOW & INFORMATIONAL FINDINGS                                                          |
+---------------------------------------------------------------------------------------+
| SEC-VULN-009: Missing Security Middleware & HTTP Headers in Express Server            |
| SEC-VULN-010: Client-Side Clearance Level Spoofing & Missing Scenario Entitlements     |
+---------------------------------------------------------------------------------------+
```

---

## 7. Impact and Evidence for Each Finding

---

### SEC-VULN-001: Hardcoded Razorpay Secret Key in Backend Source Code
- **Severity:** Critical
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-798 (Use of Hard-coded Credentials), OWASP A07:2021 (Identification and Authentication Failures)
- **Location:** [`src/server.js#L24-L25`](file:///c:/Resync-App/src/server.js#L24-L25), [`src/server.js#L65`](file:///c:/Resync-App/src/server.js#L65)
- **Code Context:**
  ```javascript
  // src/server.js:24-25
  const keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_Tg7MG8Ex6aAiEK";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "ejfQ0OO96[REDACTED]";

  // src/server.js:65
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "ejfQ0OO96[REDACTED]";
  ```
- **Security Boundary Violation:** Cryptographic secrets and API keys must be injected securely via runtime environment variables and never checked into source control or defaulted in code.
- **Impact:** An attacker who inspects the repository or decompiles the distributed application bundle obtains the merchant's Razorpay credentials. This permits unauthorized access to the Razorpay merchant account, extraction of customer transaction logs, issuance of unauthorized refunds, and forging of payment signatures.
- **Safe Verification:**
  1. Inspect `src/server.js` lines 25 and 65.
  2. Notice that if `RAZORPAY_KEY_SECRET` is unset in `.env`, the server defaults to the hardcoded string value.
- **Remediation Guidance:** Remove all fallback strings from source code. Require `process.env.RAZORPAY_KEY_SECRET` to be explicitly defined; if absent at startup, the server must fail fast with a fatal configuration error.

---

### SEC-VULN-002: Storage of Payment Gateway Private Secrets in Browser LocalStorage
- **Severity:** High
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-922 (Insecure Storage of Sensitive Information), OWASP A04:2021 (Insecure Design)
- **Location:** [`src/profile.html#L1078-L1119`](file:///c:/Resync-App/src/profile.html#L1078-L1119)
- **Code Context:**
  ```javascript
  // src/profile.html:1086-1103
  prefRzpSecret.value = localStorage.getItem("resync_razorpay_secret") || "";
  if (prefPpSecret) prefPpSecret.value = localStorage.getItem("resync_paypal_secret_key") || "";
  ...
  localStorage.setItem("resync_razorpay_secret", prefRzpSecret.value.trim());
  localStorage.setItem("resync_paypal_secret_key", prefPpSecret.value.trim());
  ```
- **Security Boundary Violation:** Browser storage (`localStorage`) is completely unencrypted and accessible to all client scripts. Gateway Secret Keys are server-only credentials that must never enter client-side code.
- **Impact:** Any script running on the client (via XSS or third-party script injection) can read `localStorage.getItem("resync_razorpay_secret")` and `resync_paypal_secret_key`, immediately compromising merchant accounts.
- **Safe Verification:**
  1. Open `src/profile.html` and inspect the "API Gateway Config" block.
  2. Observe input elements with IDs `prefRzpSecret` and `prefPpSecret` saving values directly into `localStorage`.
- **Remediation Guidance:** Completely remove the Gateway Secret fields from `profile.html`. Gateway credentials must be managed solely on the server side via protected administrative configuration.

---

### SEC-VULN-003: Client-Controlled Order Amount Permitting Arbitrary Price Tampering
- **Severity:** High
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-20 (Improper Input Validation), CWE-472 (External Control of Assumed-Immutable Web Parameter), OWASP A01:2021 (Broken Access Control)
- **Location:** [`src/server.js#L17-L23`](file:///c:/Resync-App/src/server.js#L17-L23)
- **Code Context:**
  ```javascript
  // src/server.js:17-22
  app.post("/api/create-order", async (req, res) => {
    try {
      const { amount = 900, currency = "USD" } = req.body;
      if (amount < 100) {
        return res.status(400).json({ error: "Amount must be at least 100 subunits (1.00)" });
      }
      ...
      body: JSON.stringify({
        amount: Math.round(amount),
        currency: currency,
        receipt: "rcpt_" + Date.now()
      })
  ```
- **Security Boundary Violation:** Pricing must be determined exclusively by server-side business logic and plan definitions, never by client input.
- **Impact:** An attacker can submit `{ "amount": 100, "currency": "USD" }` to `/api/create-order`, pay $1.00 instead of $9.00, and receive a legitimate Razorpay order and signature, obtaining full membership clearance at an arbitrary discount.
- **Safe Verification:**
  1. Review lines 17-22 of `src/server.js`. Notice that `amount` is extracted directly from `req.body` and used to create the Razorpay order without checking against plan IDs.
- **Remediation Guidance:** Modify the endpoint to accept a `planId` (e.g., `"specialist_monthly"`). The server must map the `planId` to an immutable, server-side price lookup table.

---

### SEC-VULN-004: Client-Side Payment Verification Bypass & Fake Upgrade Fulfillment
- **Severity:** High
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-602 (Client-Side Enforcement of Server-Side Security), OWASP A04:2021 (Insecure Design)
- **Location:** [`src/payment.html#L760-L798`](file:///c:/Resync-App/src/payment.html#L760-L798)
- **Code Context:**
  ```javascript
  // src/payment.html:788-798
  gwSubmitBtn.addEventListener('click', function() {
    gwSubmitBtn.textContent = 'PROCESSING AUTHORIZATION...';
    gwSubmitBtn.disabled = true;
    setTimeout(() => {
      const txId = 'pay_rzp_test_' + Math.random().toString(36).substring(2, 9);
      document.getElementById('gwTxId').textContent = 'PAYMENT ID: ' + txId;
      gwFormView.style.display = 'none';
      gwSuccessView.style.display = 'block';
      gwSubmitBtn.disabled = false;
    }, 1000);
  });
  ```
- **Security Boundary Violation:** Granting paid access must depend on validated cryptographic webhook callbacks or server-to-server signature verification.
- **Impact:** Users can click "Confirm Payment" with any mock/fallback method, wait 1 second, and obtain the "Specialist Clearance Upgrade Activated" screen. Furthermore, when the real Razorpay modal is invoked, its `handler(response)` callback never calls `/api/verify-payment`. The verification endpoint on the server is completely decoupled from the frontend checkout workflow.
- **Safe Verification:**
  1. Inspect `src/payment.html` lines 760-765 and 788-798.
  2. Notice that no `fetch('/api/verify-payment')` call exists anywhere in `payment.html`.
- **Remediation Guidance:** Upon payment completion in `payment.html`, the client must send `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` to `/api/verify-payment`. The server must verify the signature, record the entitlement in the database, and return a signed entitlement token.

---

### SEC-VULN-005: Critical & High Supply Chain Vulnerabilities in Build Dependencies
- **Severity:** High
- **Confidence:** High (Verified via `npm audit`)
- **Taxonomy:** CWE-22 (Improper Limitation of a Pathname to a Restricted Directory), CWE-59 (Improper Link Resolution Before File Access), OWASP A06:2021 (Vulnerable and Outdated Components)
- **Location:** [`package.json#L14`](file:///c:/Resync-App/package.json#L14), `package-lock.json`
- **Evidence:** `npm audit` recorded 18 vulnerabilities:
  - **Critical:** `tar <=7.5.18` (GHSA-23hp-3jrh-7fpw - Decompression/parse DoS via unlimited input).
  - **High:** `tar` (GHSA-34x7-hfp2-rc4v, GHSA-8qq5-rm4j-mr97, GHSA-83g3-92jg-28cx, GHSA-qffp-2rhf-9h96 - Arbitrary File Overwrite & Path Traversal via hardlinks and symlinks).
- **Security Boundary Violation:** Build dependencies and packaging tools must be kept updated to prevent archive extraction poisoning during build and distribution.
- **Impact:** Compromised packages or malicious archive assets handled during `electron-builder` operations could overwrite local files outside the destination directory.
- **Remediation Guidance:** Upgrade `electron-builder` to version `>=24.13.4` or the latest stable major release (`^26.x`), ensuring `tar` is updated to a patched version.

---

### SEC-VULN-006: Unvalidated External URL & Scheme Dispatch in Electron IPC Handler
- **Severity:** Medium
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-88 (Improper Neutralization of Argument Delimiters in a Command), OWASP A03:2021 (Injection)
- **Location:** [`main.js#L45-L51`](file:///c:/Resync-App/main.js#L45-L51), [`main.js#L81-L83`](file:///c:/Resync-App/main.js#L81-L83)
- **Code Context:**
  ```javascript
  // main.js:45-51
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) { 
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" }; // Allows non-http URLs in new Electron windows!
  });

  // main.js:81-83
  ipcMain.handle("open-external", (event, url) => {
    shell.openExternal(url); // No protocol validation!
  });
  ```
- **Security Boundary Violation:** Electron IPC handlers invoking `shell.openExternal` must enforce an allowlist of permitted protocols (strictly `https:` or `http:`).
- **Impact:** Passing an unvalidated URL (such as `file:`, `ms-msdt:`, `calculator:`, `smb:`, or local executables) to `shell.openExternal` causes the Windows shell to execute local applications, query SMB shares (leaking NTLM hashes), or launch arbitrary URI schemes.
- **Safe Verification:**
  1. Inspect `main.js` line 81. Notice that `url` is passed directly from IPC into `shell.openExternal(url)` without verifying `new URL(url).protocol`.
  2. Inspect line 50 where non-http links return `{ action: "allow" }`.
- **Remediation Guidance:**
  Validate all URLs before calling `shell.openExternal`:
  ```javascript
  ipcMain.handle("open-external", (event, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        shell.openExternal(url);
      }
    } catch (e) {}
  });
  ```

---

### SEC-VULN-007: DOM-Based Open Redirect & Script Execution in Authentication Gateway
- **Severity:** Medium
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-601 (URL Redirection to Untrusted Site), CWE-79 (Improper Neutralization of Input During Web Page Generation)
- **Location:** [`src/login.html#L605`](file:///c:/Resync-App/src/login.html#L605), [`src/login.html#L676`](file:///c:/Resync-App/src/login.html#L676), [`src/login.html#L694`](file:///c:/Resync-App/src/login.html#L694), [`src/login.html#L745`](file:///c:/Resync-App/src/login.html#L745)
- **Code Context:**
  ```javascript
  // src/login.html:605
  const params = new URLSearchParams(window.location.search);
  const redirectTarget = params.get("redirect") || "menu.html";
  ...
  // src/login.html:745
  ResyncAuth.getValidSession().then(function (session) {
    if (session) {
      window.location.href = redirectTarget; // Sinks into location.href without sanitization
    }
  });
  ```
- **Security Boundary Violation:** Redirection parameters from query strings must be validated against a strict internal route allowlist or sanitized to prevent external and pseudo-protocol navigation.
- **Impact:** If a user is directed to `login.html?redirect=javascript:alert(document.domain)` or `login.html?redirect=https://evil.com`, logging in (or being already logged in) immediately executes the Javascript scheme or navigates away to an untrusted page, potentially exposing session tokens.
- **Safe Verification:**
  1. Review `src/login.html` lines 605 and 743-747.
  2. Note that `redirectTarget` is taken directly from query params without validating whether it begins with `/`, `http`, or `javascript:`.
- **Remediation Guidance:** Enforce relative path validation:
  ```javascript
  function sanitizeRedirect(target) {
    if (!target || typeof target !== "string") return "menu.html";
    if (target.startsWith("/") || target.endsWith(".html")) {
      if (!target.includes(":") && !target.startsWith("//")) return target;
    }
    return "menu.html";
  }
  ```

---

### SEC-VULN-008: Server Exception & Information Disclosure in HMAC Signature Verifier
- **Severity:** Medium
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-209 (Generation of Error Message Containing Sensitive Information), CWE-20 (Improper Input Validation)
- **Location:** [`src/server.js#L71-L84`](file:///c:/Resync-App/src/server.js#L71-L84)
- **Code Context:**
  ```javascript
  // src/server.js:71-74
  const isMatch = crypto.timingSafeEqual(
    Buffer.from(generatedSignature, "utf-8"),
    Buffer.from(razorpay_signature, "utf-8")
  );
  ...
  // src/server.js:82-84
  } catch (err) {
    console.error("Error verifying payment signature:", err);
    res.status(500).json({ error: err.message || "Verification server error" });
  }
  ```
- **Security Boundary Violation:** In Node.js, `crypto.timingSafeEqual(bufA, bufB)` throws a fatal `RangeError: Input buffers must have the same byte length` if the two buffers differ in length.
- **Impact:** An attacker sending any signature with a length different from 64 characters causes an unhandled exception inside the crypto block, crashing through to the 500 error handler and returning internal Node runtime details (`RangeError: Input buffers must have the same byte length`) to the caller.
- **Safe Verification:**
  1. Check the Node.js documentation for `crypto.timingSafeEqual`.
  2. Notice that mismatched byte lengths trigger a runtime exception instead of returning `false`.
- **Remediation Guidance:** Validate lengths before calling `timingSafeEqual`:
  ```javascript
  const bufA = Buffer.from(generatedSignature, "utf-8");
  const bufB = Buffer.from(razorpay_signature, "utf-8");
  if (bufA.length !== bufB.length) {
    return res.status(400).json({ error: "Invalid signature format" });
  }
  const isMatch = crypto.timingSafeEqual(bufA, bufB);
  ```

---

### SEC-VULN-009: Missing Security Middleware & HTTP Headers in Express Server
- **Severity:** Low
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-693 (Protection Mechanism Failure), OWASP A05:2021 (Security Misconfiguration)
- **Location:** [`src/server.js#L6-L12`](file:///c:/Resync-App/src/server.js#L6-L12)
- **Code Context:**
  ```javascript
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.static(path.join(__dirname)));
  ```
- **Impact:** The backend lacks standard hardening: no Content Security Policy (CSP), no HSTS, no X-Content-Type-Options headers, and no rate limiting (`express-rate-limit`). The payment order creation endpoint can be spammed without throttling.
- **Remediation Guidance:** Mount `helmet` and configure rate limiting:
  ```javascript
  const helmet = require("helmet");
  const rateLimit = require("express-rate-limit");
  app.use(helmet());
  app.use("/api/", rateLimit({ windowMs: 15 * 60 * 1000, max: 100 }));
  ```

---

### SEC-VULN-010: Client-Side Clearance Level Spoofing & Missing Scenario Entitlements
- **Severity:** Low
- **Confidence:** High (Confirmed in Source)
- **Taxonomy:** CWE-285 (Improper Authorization), OWASP A01:2021 (Broken Access Control)
- **Location:** [`src/js/supabase-auth.js#L135-L157`](file:///c:/Resync-App/src/js/supabase-auth.js#L135-L157), [`src/menu.html#L737-L772`](file:///c:/Resync-App/src/menu.html#L737-L772)
- **Impact:** The "Operator" mode generates a mock session with `clearance_level: "ALPHA-SEC-4"`. In `menu.html`, there is no validation of whether the user possesses the "Specialist" paid tier before launching scenarios (`scenario.html?id=python` or `scenario.html?id=c`). All scenarios are accessible to any user regardless of payment.
- **Remediation Guidance:** Server-side entitlement checks should guard scenario assets if monetization or clearance tiers are intended to be restrictive.

---

## 8. Root-Cause Remediation Recommendations

```diff
--- a/src/server.js
+++ b/src/server.js
@@ -16,13 +16,21 @@
 
+const PLAN_PRICING = {
+  specialist_monthly: { amount: 900, currency: "USD" }
+};
+
 app.post("/api/create-order", async (req, res) => {
   try {
-    const { amount = 900, currency = "USD" } = req.body;
-    if (amount < 100) {
-      return res.status(400).json({ error: "Amount must be at least 100 subunits (1.00)" });
+    const { planId = "specialist_monthly" } = req.body;
+    const plan = PLAN_PRICING[planId];
+    if (!plan) {
+      return res.status(400).json({ error: "Invalid plan specified" });
     }
 
-    const keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_Tg7MG8Ex6aAiEK";
-    const keySecret = process.env.RAZORPAY_KEY_SECRET || "ejfQ0OO96oN9TzyB5sLhjCrg";
+    const keyId = process.env.RAZORPAY_KEY_ID;
+    const keySecret = process.env.RAZORPAY_KEY_SECRET;
+    if (!keyId || !keySecret) {
+      return res.status(500).json({ error: "Payment service configuration error" });
+    }
```

```diff
--- a/main.js
+++ b/main.js
@@ -45,7 +45,8 @@ function createWindow() {
   mainWindow.webContents.setWindowOpenHandler(({ url }) => {
-    if (url.startsWith("http")) { 
+    const parsed = new URL(url);
+    if (parsed.protocol === "https:" || parsed.protocol === "http:") { 
       shell.openExternal(url);
       return { action: "deny" };
     }
-    return { action: "allow" };
+    return { action: "deny" };
   });
```

---

## 9. Prioritized Remediation Roadmap

1. **Phase 1 (Immediate / Critical — Within 24 Hours):**
   - Invalidate all existing Razorpay test/live API keys from the Razorpay dashboard.
   - Remove hardcoded Razorpay secrets from `src/server.js`.
   - Remove gateway secret key input fields from `src/profile.html`.
2. **Phase 2 (High Priority — Within 72 Hours):**
   - Enforce server-side price lookup in `/api/create-order`.
   - Fix buffer length mismatch check in `crypto.timingSafeEqual` in `src/server.js`.
   - Implement real server-side payment verification integration in `src/payment.html`.
3. **Phase 3 (Medium Priority — Within 1 Week):**
   - Restrict protocol handling in `main.js` (`shell.openExternal`).
   - Sanitize redirect URLs in `src/login.html`.
   - Update `electron-builder` and resolve vulnerable dependencies discovered by `npm audit`.
4. **Phase 4 (Hardening & Quality Gate):**
   - Add security middleware (`helmet`, `express-rate-limit`).
   - Implement regression tests verifying payment validation failures and redirect sanitization.

---

## 10. Recommended Security Regression Tests

```javascript
// test/security.test.js (Conceptual Jest / Mocha Suite)
const request = require("supertest");
const app = require("../src/server");

describe("Security Regression Checks", () => {
  test("SEC-VULN-003: /api/create-order must reject client-supplied amount manipulation", async () => {
    const res = await request(app)
      .post("/api/create-order")
      .send({ amount: 100, planId: "specialist_monthly" });
    // Should charge the catalog price (900), not the client-supplied amount (100)
    expect(res.body.amount).toBe(900);
  });

  test("SEC-VULN-008: /api/verify-payment must safely reject mismatched buffer lengths without 500 error", async () => {
    const res = await request(app)
      .post("/api/verify-payment")
      .send({
        razorpay_order_id: "order_123",
        razorpay_payment_id: "pay_123",
        razorpay_signature: "short"
      });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/signature/i);
  });
});
```

---

## 11. Blocked, Unavailable, or Incomplete Checks

- **Live OAuth Provider Integration:** Live Supabase external redirects (GitHub/Google OAuth) were inspected statically; live browser interaction with external identity providers was not performed to adhere to the non-destructive/no external service testing rule.
- **Production Secret Rotation:** Actual invalidation of the exposed Razorpay API secret key must be executed directly by the repository owner in the Razorpay dashboard.

---

## 12. Residual Risks and Limitations

- **Client-Side Simulation Nature:** Because Re-Sync runs coding scenarios as a client-side web application, any user can inspect client source code or alter local state variables in DevTools. If scenarios must be strictly proprietary or certified, an isolated cloud execution sandbox (e.g. Docker container worker) would be required.

---

## 13. Final Posture Assessment

The **Re-Sync** codebase exhibits an engaging UI and architecture, but possesses high-risk security flaws in its payment processing and credential handling implementations. By removing hardcoded secrets from source code, eliminating sensitive key fields from the browser UI, strictly controlling order pricing on the server, and validating Electron IPC navigation boundaries, the application's security posture will meet professional standards.

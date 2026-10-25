# Re-Sync API & Integration Specification

This document provides the authoritative API reference for Re-Sync's local Express daemon ([`src/server.js`](../../src/server.js)), administrative routing framework ([`src/admin/routes.js`](../../src/admin/routes.js)), and Electron desktop IPC context bridge ([`preload.js`](../../preload.js)).

---

## 1. Route Inventory Summary

The backend daemon exposes 14 primary HTTP endpoints, categorized into five distinct functional zones:

```mermaid
pie title Route Distribution by Security Zone
    "Public Endpoints" : 2
    "Authenticated Client Endpoints" : 6
    "Administrative Endpoints (AAL2)" : 4
    "Payment Webhook Endpoints" : 1
    "OpenAPI Aliases" : 1
```

---

## 2. Public Endpoints (Unauthenticated)

### 2.1 `GET /health`
- **Purpose:** Daemon health probe and dynamic port binding verification.
- **Authentication:** None (Public).
- **Rate Limit:** 100 requests / 15 minutes.
- **Source File:** `src/server.js:46-52`
- **Associated Test:** `test/security.test.js` (`P1-T1`)
- **Response Format (200 OK):**
  ```json
  {
    "status": "ok",
    "timestamp": "2026-10-23T04:00:00.000Z",
    "uptime": 124.5,
    "port": 3000
  }
  ```

### 2.2 `GET /api/public/challenges`
- **Purpose:** Public challenge catalog projection for unauthenticated browsing.
- **Authentication:** None (Public).
- **Rate Limit:** 100 requests / 15 minutes.
- **Source File:** `src/server.js:55-75`
- **Response Format (200 OK):**
  ```json
  {
    "success": true,
    "challenges": [
      {
        "id": "beg-py-01",
        "title": "Distributed Counter",
        "tier": "BEGINNER",
        "language": "python"
      }
    ]
  }
  ```

---

## 3. Authenticated Client Endpoints (`/api/client/*`)

All endpoints in this section require an HTTP header:  
`Authorization: Bearer <supabase_jwt>`

### 3.1 `POST /api/client/submissions/evaluate`
- **Purpose:** Evaluates a student code submission against challenge test harnesses.
- **Authentication:** Required (`requireAuth`).
- **Authorization:** Standard User.
- **Rate Limit:** 20 submissions / 5 minutes per user.
- **Source File:** `src/server.js:2210-2285`
- **Associated Test:** `test/api-evaluate.test.js`, `test/pentagi-assessment.test.js` (`PENTAGI-DEV-004`)
- **Request Body (JSON):**
  ```json
  {
    "challengeId": "beg-py-01",
    "sourceCode": "def solve(): return 42",
    "languageId": "python",
    "files": {
      "solution.py": "def solve(): return 42"
    },
    "timeoutMs": 5000
  }
  ```
- **Response Format (200 OK):**
  ```json
  {
    "success": true,
    "status": "PASSED",
    "score": 95,
    "breakdown": {
      "functionality": 60,
      "performance": 15,
      "memory": 10,
      "codeQuality": 10,
      "complexity": 0
    },
    "output": "All 12 test assertions passed successfully.",
    "executionTimeMs": 240
  }
  ```
- **Error Responses:**
  - `400 Bad Request`: Missing `challengeId` or `sourceCode`.
  - `401 Unauthorized`: Missing or invalid Bearer token.
  - `500 Internal Error`: Submitting non-JSON text triggers `TypeError` destructuring on undefined `req.body` (`SEC-004`).

### 3.2 `POST /api/client/create-order`
- **Purpose:** Initiates a Razorpay payment order for subscription upgrade.
- **Authentication:** Required (`requireAuth`).
- **Authorization:** Standard User.
- **Rate Limit:** 10 requests / minute.
- **Source File:** `src/server.js:740-820`
- **Associated Test:** `test/security.test.js` (`SEC-VULN-003`), `test/pentagi-assessment.test.js` (`PENTAGI-MEM-002`)
- **Request Body (JSON):**
  ```json
  {
    "planId": "specialist_monthly"
  }
  ```
- **Security Logic:** Looks up authoritative plan price from server `PLAN_CATALOG` (99900 paise = ₹999). Client-supplied `amount` is ignored.
- **Response Format (200 OK):**
  ```json
  {
    "success": true,
    "order_id": "order_P1a2B3c4D5e6F7",
    "amount": 99900,
    "currency": "INR",
    "key_id": "rzp_test_..."
  }
  ```

### 3.3 `POST /api/client/verify-payment`
- **Purpose:** Verifies Razorpay HMAC signature and activates user entitlement.
- **Authentication:** Required (`requireAuth`).
- **Source File:** `src/server.js:930-1090`
- **Associated Test:** `test/security.test.js` (`SEC-VULN-008`), `test/pentagi-assessment.test.js` (`PENTAGI-MEM-001`)
- **Request Body (JSON):**
  ```json
  {
    "razorpay_order_id": "order_P1a2B3c4D5e6F7",
    "razorpay_payment_id": "pay_Q8x9Y0z1A2b3C4",
    "razorpay_signature": "6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
  }
  ```
- **Security Logic:** `crypto.timingSafeEqual` prevents timing attacks on signature strings.
- **Response Format (200 OK):**
  ```json
  {
    "success": true,
    "message": "Payment verified and entitlement activated.",
    "entitlement": {
      "plan_id": "specialist_monthly",
      "is_active": true,
      "expires_at": "2026-11-22T04:00:00.000Z"
    }
  }
  ```

### 3.4 `GET /api/client/order-status/:orderId`
- **Purpose:** Inquires order state and reconciles unconfirmed transactions.
- **Authentication:** Required (`requireAuth`).
- **Source File:** `src/server.js:1135-1235`
- **Associated Test:** `test/pentagi-assessment.test.js` (`PENTAGI-ADV-001`, `PENTAGI-ADV-002`, `PENTAGI-ADV-005`)
- **Response Format (200 OK):**
  ```json
  {
    "success": true,
    "order_id": "order_P1a2B3c4D5e6F7",
    "plan_id": "specialist_monthly",
    "amount": 99900,
    "currency": "INR",
    "status": "paid",
    "is_active": true
  }
  ```
- **Security Boundary Note (`SEC-002`):** If an order has `user_id === null` in the database, the conditional `if (order.user_id && order.user_id !== userId)` evaluates to falsy, disclosing the order payload to any authenticated user.

### 3.5 `POST /api/client/claim-admin`
- **Purpose:** Synchronizes operator privileges for configured allowlisted administrators.
- **Authentication:** Required (`requireAuth`).
- **Source File:** `src/server.js:2765-2800`
- **Associated Test:** `test/pentagi-assessment.test.js` (`PENTAGI-ADV-004`)
- **Security Boundary Note (`SEC-001`):** Server evaluates `(user.email || user.user_metadata?.email || "")` against `RESYNC_ADMIN_EMAILS`. Updates caller's role to `'admin'` in `user_roles` and `profiles`.

### 3.6 `POST /api/client/ai-diagnose`
- **Purpose:** Generates Socratic debugging guidance for students.
- **Authentication:** Required (`requireAuth`).
- **Source File:** `src/server.js:2460-2520`
- **Associated Test:** `test/ai-advisor.test.js`, `test/architect-chatbot-socratic.test.js`
- **Request Body (JSON):**
  ```json
  {
    "challengeId": "beg-py-01",
    "sourceCode": "...",
    "userQuery": "Why am I seeing deadlocks in test 3?"
  }
  ```
- **Response Format (200 OK):**
  ```json
  {
    "success": true,
    "reply": "Consider the order in which locks are acquired across concurrent threads...",
    "socraticLevel": 2
  }
  ```

---

## 4. Protected Administrative Endpoints (`/api/admin/*`)

Mounted under `src/admin/routes.js`. Protected by `standardGuard` requiring:
1. `role === 'admin'` in `user_roles`.
2. Authenticator Assurance Level 2 (`tokenAal === 'aal2'`).

### 4.1 `GET /api/admin/metrics`
- **Purpose:** System performance, telemetry summary, and memory usage.
- **Authentication:** Required (`standardGuard`).
- **MFA Requirement:** AAL2 TOTP.
- **Source File:** `src/admin/routes.js:68-80`
- **Response Format (200 OK):**
  ```json
  {
    "ok": true,
    "system": {
      "memoryUsageMb": 142.8,
      "uptimeSeconds": 3600,
      "cpuUsagePercent": 2.4
    },
    "telemetry": {
      "totalRequests": 1250,
      "errorCount": 3,
      "avgResponseMs": 14.2
    }
  }
  ```

### 4.2 `GET /api/admin/telemetry`
- **Purpose:** Ring buffer event log of recent operational metrics and errors.
- **Authentication:** Required (`standardGuard`).
- **MFA Requirement:** AAL2 TOTP.
- **Source File:** `src/admin/routes.js:85-98`

### 4.3 `GET /api/admin/users`
- **Purpose:** Administrative user list with pagination and role filtering.
- **Authentication:** Required (`standardGuard`).
- **MFA Requirement:** AAL2 TOTP.
- **Source File:** `src/admin/routes.js:105-135`

### 4.4 `POST /api/admin/reconfigure`
- **Purpose:** Dynamic configuration modification and cache flushes.
- **Authentication:** Required (`sensitiveMutationGuard`).
- **MFA Requirement:** AAL2 TOTP + Recent Authentication within 600 seconds (`maxMfaAgeSeconds: 600`).
- **Source File:** `src/admin/routes.js:180-210`

---

## 5. Webhook Endpoints

### 5.1 `POST /api/client/webhook`
- **Purpose:** Asynchronous payment notification handler from Razorpay.
- **Authentication:** Signature-based (Razorpay Webhook Secret).
- **Source File:** `src/server.js:340-440`
- **Security Logic:** Captured as raw bytes before JSON parsing; validated using `crypto.createHmac("sha256", secret).update(rawBody).digest("hex")`. Deduplicated against `payment_events`.

---

## 6. Desktop Electron IPC API (`preload.js`)

Exposed to the renderer process via `window.api`:

| IPC Channel | Direction | Payload | Return Value | Security Constraints |
| :--- | :---: | :--- | :--- | :--- |
| `get-backend-status` | Invoke (`handle`) | None | `{ isPackaged, apiUrl, serverPort }` | Sanitized; returns local origin only |
| `get-api-base-url` | Invoke (`handle`) | None | `string` (e.g. `http://127.0.0.1:3000`) | Validates URL scheme (`http:` / `https:`) |
| `get-crash-path` | Invoke (`handle`) | None | `string` (Path to crash dumps) | Safe path retrieval |
| `auth-callback` | Event (`on`) | `string` (Deep link URL) | None | Sanitized `resync://` protocol URLs |

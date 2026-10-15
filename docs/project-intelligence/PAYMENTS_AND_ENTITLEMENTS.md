# RE-SYNC — PAYMENTS AND ENTITLEMENTS SPECIFICATION

**Document ID:** `DOC-RESYNC-PAY-005`  
**Classification:** Payment Gateway & Commercial Entitlement Specification  
**Author:** Coordinated Senior Engineering Team  
**Date:** October 14, 2026  
**Status:** Complete & Verified Against Codebase  

---

## 1. End-to-End Payment Lifecycle

The Re-Sync commercial access model gates advanced simulation scenarios (specifically SCN-002, the C Vortex scenario) behind a paid tier designated as **Specialist Clearance**.

```mermaid
sequenceDiagram
    autonumber
    actor Player as Operator
    participant Client as payment.html (UI)
    participant Server as src/server.js (Local Backend)
    participant Razorpay as Razorpay API (Cloud)
    participant Supabase as Supabase DB (Cloud)

    %% Step 1: Order Generation
    Player->>Client: Clicks "LAUNCH RAZORPAY CHECKOUT"
    Client->>Server: POST /api/client/create-order { planId: "specialist_monthly", userId }
    Server->>Server: Validate planId in PLAN_CATALOG (INR 99900 paise)
    Server->>Razorpay: POST /v1/orders (Basic Auth: KEY_ID + KEY_SECRET)
    Razorpay-->>Server: 200 OK { id: "order_xyz", amount: 99900, currency: "INR" }
    Server-->>Client: 200 OK { order_id, amount, currency, key_id, plan_name }

    %% Step 2: Checkout Modal
    Client->>Razorpay: Open Razorpay Checkout Modal (SDK)
    Player->>Razorpay: Selects Card / UPI / NetBanking & Completes Payment
    Razorpay-->>Client: Modal callback handler({ order_id, payment_id, signature })

    %% Step 3: Cryptographic Verification
    Client->>Server: POST /api/client/verify-payment { order_id, payment_id, signature, user_id }
    Server->>Server: Compute HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
    Server->>Server: crypto.timingSafeEqual(expectedBuf, signatureBuf)
    Server->>Server: Calculate expires_at = NOW() + 30 days
    Server->>Supabase: INSERT INTO entitlements (user_id, plan_id, order_id, payment_id, verified_at, expires_at, is_active)
    Supabase-->>Server: 201 Created
    Server-->>Client: 200 OK { success: true, plan_id: "specialist_monthly", expires_at }
    Client->>Player: Display Success View & Activate Specialist HUD

    %% Parallel Path: Webhook (Currently Inaccessible)
    Note over Razorpay,Server: Webhook Path (Fails in local dev / distribution)
    Razorpay-.->Server: POST /api/client/webhook [UNREACHABLE ON LOCALHOST]
```

---

## 2. Catalog & Pricing Architecture

Pricing is strictly managed on the server side via an immutable JavaScript object in [`src/server.js:208-217`](file:///c:/Resync-App/src/server.js#L208-L217):

```javascript
const PLAN_CATALOG = Object.freeze({
  specialist_monthly: {
    planId: "specialist_monthly",
    name: "Specialist Clearance Plan Subscription",
    amount: 99900, // ₹999.00 INR (99900 paise)
    currency: "INR",
    clearanceTier: "SPECIALIST",
    label: "Specialist — Monthly",
  },
});
```

### Currency & Unit Precision
- **Currency:** `INR` (Indian Rupee).
- **Subunit:** All amounts are integer subunits (paise). ₹999.00 is represented as `99900`.
- **Client Disregard:** In `POST /api/client/create-order`, any client-injected `amount` or `currency` is ignored; the server looks up `planId` exclusively against `PLAN_CATALOG`. This is covered by automated regression tests in `test/security.test.js:89-122`.

---

## 3. Cryptographic Verification Mechanisms

### 3.1 Checkout Verification (`POST /api/client/verify-payment`)
When a user completes payment in the Razorpay Checkout modal, Razorpay returns three parameters to the frontend callback:
1. `razorpay_order_id`
2. `razorpay_payment_id`
3. `razorpay_signature`

The backend verification algorithm implemented in [`src/server.js:362-378`](file:///c:/Resync-App/src/server.js#L362-L378) is:
```javascript
const body = `${razorpay_order_id}|${razorpay_payment_id}`;
const generatedSignature = crypto
  .createHmac("sha256", keySecret)
  .update(body)
  .digest("hex");

const bufA = Buffer.from(generatedSignature, "utf-8");
const bufB = Buffer.from(razorpay_signature, "utf-8");

if (bufA.length !== bufB.length) {
  return res.status(400).json({ error: "Invalid signature format" });
}

const isMatch = crypto.timingSafeEqual(bufA, bufB);
```

#### Defensive Controls:
- **Buffer Length Check:** `timingSafeEqual` throws an unhandled exception if buffer lengths differ. The pre-check `bufA.length !== bufB.length` guarantees safe termination with HTTP 400.
- **Timing Attack Mitigation:** Constant-time comparison ensures signatures cannot be brute-forced byte-by-byte via execution timing analysis.

### 3.2 Webhook Verification (`POST /api/client/webhook`)
Inbound webhook events from Razorpay provide a signature in the HTTP header `X-Razorpay-Signature`.

To ensure the HMAC hash is calculated against the exact raw bytes transmitted across the wire (avoiding serialization variations in JSON key ordering or whitespace), the webhook endpoint uses `express.raw({ type: "application/json" })` **mounted before standard body parsers** ([`src/server.js:127-129`](file:///c:/Resync-App/src/server.js#L127-L129)).

---

## 4. Entitlement Persistence & Expiration State Machine

```mermaid
stateDiagram-v2
    [*] --> GUEST: Account Created / Sign In
    GUEST --> PENDING: Initialize Checkout (create-order)
    PENDING --> SPECIALIST: Payment Verified (expires_at = NOW + 30d)
    PENDING --> GUEST: Modal Dismissed / Payment Failed
    
    SPECIALIST --> SPECIALIST: Active Access (< 30 days elapsed)
    SPECIALIST --> EXPIRED: 30 days elapsed (NOW > expires_at)
    EXPIRED --> GUEST: Auto-downgraded on /api/client/entitlement query
    EXPIRED --> SPECIALIST: Renewal Payment Verified (+ 30d)
    SPECIALIST --> REVOKED: Account Deleted (DELETE /api/client/account)
    REVOKED --> [*]
```

### Table Structure: `public.entitlements`
- `user_id` (UUID): The customer identity.
- `plan_id` (text): `'specialist_monthly'`.
- `razorpay_order_id` (text): Unique order ID from Razorpay.
- `razorpay_payment_id` (text): Transaction ID from Razorpay.
- `verified_at` (timestamptz): Timestamp of verification.
- `expires_at` (timestamptz): 30 days post-verification (`verified_at + INTERVAL '30 days'`).
- `is_active` (boolean): Active status flag.

### Active Access Checking Logic
When `GET /api/client/entitlement` is queried:
1. The server extracts the caller's JWT and queries the most recent record where `is_active = true`.
2. If `new Date(entitlement.expires_at) < new Date()`, the server executes an asynchronous update setting `is_active: false` and responds with:
   `{ plan: "free", clearance: "GUEST" }`.
3. If active, it returns:
   `{ plan: "specialist_monthly", clearance: "SPECIALIST" }`.

---

## 5. Missing Payment Capabilities (Commercial Gaps)

1. **No Recurring Billing / Auto-Debit:** The current implementation is a **single-charge 30-day fixed grant**, not an automated subscription. Razorpay Subscriptions API (which uses billing plans, auth transactions, and recurring mandate debits via e-Mandate/UPI AutoPay) is not implemented. When 30 days lapse, the user simply loses access and must manually repurchase.
2. **No Refund Processing:** If a refund is issued via the Razorpay dashboard, Re-Sync has no listener to automatically revoke the entitlement.
3. **No Dispute / Chargeback Handling:** Chargeback events (`payment.disputed`) are unhandled.
4. **No Grace Periods:** Access terminates immediately at the 30-day boundary without warning or grace intervals.
5. **Replay Vulnerability on Manual Verify:** `POST /api/client/verify-payment` performs a plain `.insert()`. If the database lacks a `UNIQUE` constraint on `razorpay_payment_id`, the same transaction could theoretically be inserted multiple times.

---

## 6. Live Payment Readiness & Transition Checklist

To transition from Razorpay Test Mode to Live Payments, the following technical and merchant steps are required:

### Technical Codebase Configuration:
- [ ] Transition `RAZORPAY_KEY_ID` from `rzp_test_*` to `rzp_live_*` in production environment variables.
- [ ] Set `RAZORPAY_KEY_SECRET` with the live merchant secret.
- [ ] Migrate backend (`src/server.js`) to a hosted public cloud server with a verified SSL/TLS domain (e.g. `https://api.resync.app`).
- [ ] Register the public webhook URL in the Razorpay Dashboard under **Settings -> Webhooks**:
  - Webhook URL: `https://api.resync.app/api/client/webhook`
  - Secret: Populate `RAZORPAY_WEBHOOK_SECRET`
  - Active Events: `payment.captured`, `payment.failed`, `refund.processed`
- [ ] Remove legacy `src/js/razorpay-config.js` and clean up unused script imports.

### Razorpay Merchant Account Requirements (External Gate):
- [ ] Complete Razorpay KYC verification (requires registered Indian business entity, GSTIN, PAN, and active bank account).
- [ ] Publish mandatory compliance pages publicly (Terms of Service, Privacy Policy, Refund & Cancellation Policy, Contact Us). *Pages are written in `src/terms.html`, `src/privacy.html`, `src/refund.html`, but must be accessible on a public website domain for Razorpay account activation.*
- [ ] Activate International Payments in Razorpay dashboard if non-Indian cards/currencies will be accepted.

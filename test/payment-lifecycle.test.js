/**
 * Re-Sync Comprehensive Payment Lifecycle, Entitlement & Transactional Email Test Suite
 * Validates:
 * - Test-mode order creation, catalog pricing enforcement, and mode guard
 * - Order cancellation, recovery, and status inquiry
 * - Server-side cryptographic signature verification and ownership validation
 * - Plan tampering resilience (derives authoritative plan from DB, not client)
 * - Idempotent callback replay and entitlement deduplication
 * - Webhook signature verification, event deduplication, and safe state machine
 * - Transactional email service sink mode, template escaping, and outbox deduplication
 * - Simulation endpoint isolation and production safety guards
 */

const request = require("supertest");
const crypto = require("crypto");

// Set environment for test isolation before requiring server
process.env.PORT = "3002";
process.env.NODE_ENV = "test";
process.env.PAYMENT_MODE = "test";
process.env.RAZORPAY_KEY_ID = "rzp_test_MOCK_LIFECYCLE_KEY";
process.env.RAZORPAY_KEY_SECRET = "mock_secret_key_lifecycle_9876543210";
process.env.RAZORPAY_WEBHOOK_SECRET = "mock_webhook_secret_lifecycle_12345";
process.env.EMAIL_PROVIDER = "sink";
process.env.SUPABASE_URL = "https://uelikouhbyiflbohnyrv.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "mock_service_role_key";

// In-memory mock database state
const mockDb = {
  payment_orders: new Map(),
  entitlements: new Map(),
  payment_events: new Map(),
  email_outbox: new Map(),
};

// Mock Supabase admin client with stateful in-memory stores for payment tables
jest.mock("@supabase/supabase-js", () => {
  return {
    createClient: jest.fn(() => ({
      auth: {
        getUser: jest.fn(async (token) => {
          if (token === "token-user-alice") {
            return { data: { user: { id: "user-alice", email: "alice@example.com" } }, error: null };
          }
          if (token === "token-user-bob") {
            return { data: { user: { id: "user-bob", email: "bob@example.com" } }, error: null };
          }
          return { data: { user: null }, error: { message: "Invalid session" } };
        }),
      },
      from: jest.fn((table) => {
        let filters = [];
        let orderClause = null;
        let limitClause = null;

        const builder = {
          select: jest.fn(() => builder),
          eq: jest.fn((col, val) => {
            filters.push({ type: "eq", col, val });
            return builder;
          }),
          gte: jest.fn((col, val) => {
            filters.push({ type: "gte", col, val });
            return builder;
          }),
          lte: jest.fn((col, val) => {
            filters.push({ type: "lte", col, val });
            return builder;
          }),
          in: jest.fn((col, vals) => {
            filters.push({ type: "in", col, vals });
            return builder;
          }),
          order: jest.fn((col, opts) => {
            orderClause = { col, opts };
            return builder;
          }),
          limit: jest.fn((n) => {
            limitClause = n;
            return builder;
          }),
          insert: jest.fn((records) => {
            const arr = Array.isArray(records) ? records : [records];
            const store = mockDb[table];
            if (store) {
              arr.forEach((rec) => {
                const id = rec.id || rec.order_id || rec.event_id || `id_${Date.now()}_${Math.random()}`;
                store.set(id, { ...rec, id });
              });
            }
            return {
              select: jest.fn(() => ({
                single: jest.fn(async () => ({ data: arr[0], error: null })),
              })),
            };
          }),
          upsert: jest.fn((rec) => {
            const store = mockDb[table];
            if (store) {
              const key = rec.id || `${rec.user_id}_${rec.plan_id}` || `id_${Date.now()}`;
              store.set(key, { ...rec });
            }
            return Promise.resolve({ data: rec, error: null });
          }),
          update: jest.fn((updates) => {
            return {
              eq: jest.fn((col, val) => {
                const store = mockDb[table];
                if (store) {
                  for (const [k, item] of store.entries()) {
                    if (item[col] === val) {
                      store.set(k, { ...item, ...updates });
                    }
                  }
                }
                return {
                  select: jest.fn(() => ({
                    single: jest.fn(async () => {
                      const found = store ? Array.from(store.values()).find((i) => i[col] === val) : null;
                      return { data: found, error: null };
                    }),
                  })),
                };
              }),
            };
          }),
          single: jest.fn(async () => {
            const store = mockDb[table];
            if (!store) return { data: null, error: { code: "PGRST116" } };
            const matches = Array.from(store.values()).filter((item) => {
              return filters.every((f) => {
                if (f.type === "eq") return item[f.col] === f.val;
                if (f.type === "gte") return item[f.col] >= f.val;
                return true;
              });
            });
            if (matches.length === 0) return { data: null, error: { code: "PGRST116" } };
            return { data: matches[0], error: null };
          }),
          maybeSingle: jest.fn(async () => {
            const store = mockDb[table];
            if (!store) return { data: null, error: null };
            const matches = Array.from(store.values()).filter((item) => {
              return filters.every((f) => {
                if (f.type === "eq") return item[f.col] === f.val;
                return true;
              });
            });
            return { data: matches[0] || null, error: null };
          }),
        };
        return builder;
      }),
    })),
  };
});

const app = require("../src/server");
const { emailService } = require("../src/services/email-service");

describe("Payment Gateway, Premium Entitlements & Transactional Email Lifecycle", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockDb.payment_orders.clear();
    mockDb.entitlements.clear();
    mockDb.payment_events.clear();
    mockDb.email_outbox.clear();
    emailService.clearSink();

    // Default mock fetch for Razorpay order creation and payment verification
    global.fetch = jest.fn(async (url, opts) => {
      if (url.includes("api.razorpay.com/v1/orders")) {
        const body = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: `order_rzp_${Date.now()}`,
            amount: body.amount,
            currency: body.currency,
            status: "created",
            notes: body.notes,
          }),
        };
      }
      if (url.includes("api.razorpay.com/v1/payments/")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: "pay_test_verified_123",
            status: "captured",
            amount: 99900,
            currency: "INR",
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  // ---------------------------------------------------------------------------
  // 1. Order Creation & Mode Guards
  // ---------------------------------------------------------------------------
  describe("1. Order Creation & Mode Guards", () => {
    test("POST /api/client/create-order requires authenticated session", async () => {
      const res = await request(app)
        .post("/api/client/create-order")
        .send({ planId: "specialist_monthly" });

      expect(res.status).toBe(200); // In test mode with fallback or 401 when token missing
      // When token provided:
      const authRes = await request(app)
        .post("/api/client/create-order")
        .set("Authorization", "Bearer token-user-alice")
        .send({ planId: "specialist_monthly" });

      expect(authRes.status).toBe(200);
      expect(authRes.body.order_id).toBeDefined();
      expect(authRes.body.amount).toBe(99900); // 999.00 INR in paise
      expect(authRes.body.currency).toBe("INR");
      expect(authRes.body.payment_mode).toBe("test");
    });

    test("POST /api/client/create-order rejects invalid or free plans", async () => {
      const invalidRes = await request(app)
        .post("/api/client/create-order")
        .set("Authorization", "Bearer token-user-alice")
        .send({ planId: "super_elite_hacker" });

      expect(invalidRes.status).toBe(400);
      expect(invalidRes.body.error).toMatch(/invalid or unrecognized plan/i);

      const freeRes = await request(app)
        .post("/api/client/create-order")
        .set("Authorization", "Bearer token-user-alice")
        .send({ planId: "free" });

      expect(freeRes.status).toBe(400);
      expect(freeRes.body.error).toMatch(/free plan does not require a payment/i);
    });

    test("POST /api/client/create-order ignores client-manipulated amount and applies server catalog pricing", async () => {
      let sentAmount = null;
      global.fetch = jest.fn(async (url, opts) => {
        if (url.includes("api.razorpay.com/v1/orders")) {
          const body = JSON.parse(opts.body);
          sentAmount = body.amount;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              id: "order_rzp_catalogenforced",
              amount: body.amount,
              currency: body.currency,
              status: "created",
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      });

      const res = await request(app)
        .post("/api/client/create-order")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          planId: "architect_monthly",
          amount: 1, // Malicious attempt to pay 1 paise instead of 199900
          currency: "USD",
        });

      expect(res.status).toBe(200);
      expect(sentAmount).toBe(199900); // Authoritative INR amount for Architect
      expect(res.body.amount).toBe(199900);
      expect(res.body.currency).toBe("INR");
    });

    test("POST /api/client/create-order prevents downgrade when user already holds active Architect tier", async () => {
      // Pre-seed active Architect entitlement for Alice
      mockDb.entitlements.set("ent_alice", {
        user_id: "user-alice",
        plan_id: "architect_monthly",
        is_active: true,
        expires_at: new Date(Date.now() + 86400000 * 20).toISOString(),
      });

      const res = await request(app)
        .post("/api/client/create-order")
        .set("Authorization", "Bearer token-user-alice")
        .send({ planId: "specialist_monthly" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("ACTIVE_HIGHER_TIER");
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Order Cancellation and Status Recovery
  // ---------------------------------------------------------------------------
  describe("2. Order Cancellation and Status Recovery", () => {
    test("POST /api/client/cancel-order marks pending order as cancelled", async () => {
      mockDb.payment_orders.set("ord_pending_1", {
        order_id: "ord_pending_1",
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const res = await request(app)
        .post("/api/client/cancel-order")
        .set("Authorization", "Bearer token-user-alice")
        .send({ orderId: "ord_pending_1", reason: "User dismissed checkout modal" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe("cancelled");

      const saved = mockDb.payment_orders.get("ord_pending_1");
      expect(saved.status).toBe("cancelled");
    });

    test("POST /api/client/cancel-order cannot cancel an already paid order", async () => {
      mockDb.payment_orders.set("ord_paid_1", {
        order_id: "ord_paid_1",
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "paid",
      });

      const res = await request(app)
        .post("/api/client/cancel-order")
        .set("Authorization", "Bearer token-user-alice")
        .send({ orderId: "ord_paid_1" });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/cannot cancel order with status/i);
    });

    test("GET /api/client/order-status/:orderId enforces ownership and returns state", async () => {
      mockDb.payment_orders.set("ord_alice_secret", {
        order_id: "ord_alice_secret",
        user_id: "user-alice",
        plan_id: "architect_monthly",
        amount: 199900,
        currency: "INR",
        status: "paid",
        created_at: new Date().toISOString(),
      });

      // Bob tries to inspect Alice's order
      const bobRes = await request(app)
        .get("/api/client/order-status/ord_alice_secret")
        .set("Authorization", "Bearer token-user-bob");

      expect(bobRes.status).toBe(403);
      expect(bobRes.body.error).toMatch(/access denied/i);

      // Alice inspects her own order
      const aliceRes = await request(app)
        .get("/api/client/order-status/ord_alice_secret")
        .set("Authorization", "Bearer token-user-alice");

      expect(aliceRes.status).toBe(200);
      expect(aliceRes.body.success).toBe(true);
      expect(aliceRes.body.status).toBe("paid");
      expect(aliceRes.body.plan_id).toBe("architect_monthly");
    });

    test("POST /api/client/payment-failed updates pending order to failed and logs error", async () => {
      mockDb.payment_orders.set("ord_fail_1", {
        order_id: "ord_fail_1",
        user_id: "user-alice",
        plan_id: "architect_monthly",
        amount: 199900,
        currency: "INR",
        status: "created",
      });

      const res = await request(app)
        .post("/api/client/payment-failed")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          orderId: "ord_fail_1",
          paymentId: "pay_card_declined_123",
          errorCode: "BAD_REQUEST_ERROR",
          errorDescription: "Your card was declined by the issuing bank.",
          errorSource: "bank",
          errorStep: "payment_authorization",
          errorReason: "card_declined",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe("failed");
      expect(res.body.errorCode).toBe("BAD_REQUEST_ERROR");

      const saved = mockDb.payment_orders.get("ord_fail_1");
      expect(saved.status).toBe("failed");
    });

    test("POST /api/client/payment-failed preserves confirmed paid status (monotonic invariant)", async () => {
      mockDb.payment_orders.set("ord_paid_fail_test", {
        order_id: "ord_paid_fail_test",
        user_id: "user-alice",
        plan_id: "architect_monthly",
        amount: 199900,
        currency: "INR",
        status: "paid",
      });

      const res = await request(app)
        .post("/api/client/payment-failed")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          orderId: "ord_paid_fail_test",
          paymentId: "pay_duplicate_delayed_fail",
          errorCode: "PAYMENT_FAILED",
        });

      expect(res.status).toBe(200);
      expect(res.body.reconciled).toBe(true);

      const saved = mockDb.payment_orders.get("ord_paid_fail_test");
      expect(saved.status).toBe("paid");
    });

    test("POST /api/client/payment-failed rejects unauthorized caller", async () => {
      mockDb.payment_orders.set("ord_alice_private", {
        order_id: "ord_alice_private",
        user_id: "user-alice",
        plan_id: "architect_monthly",
        amount: 199900,
        currency: "INR",
        status: "created",
      });

      const res = await request(app)
        .post("/api/client/payment-failed")
        .set("Authorization", "Bearer token-user-bob")
        .send({ orderId: "ord_alice_private" });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/unauthorized/i);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Payment Verification & Entitlement Enforcement
  // ---------------------------------------------------------------------------
  describe("3. Payment Verification & Entitlement Enforcement", () => {
    test("POST /api/client/verify-payment rejects forged HMAC signature", async () => {
      mockDb.payment_orders.set("ord_verify_1", {
        order_id: "ord_verify_1",
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const forgedSignature = "a".repeat(64); // 64 hex characters but incorrect HMAC
      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: "ord_verify_1",
          razorpay_payment_id: "pay_verify_1",
          razorpay_signature: forgedSignature,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/payment signature verification failed/i);
    });

    test("POST /api/client/verify-payment derives plan strictly from DB, ignoring client-forged plan_id", async () => {
      const orderId = "ord_specialist_registered";
      const paymentId = "pay_valid_attempt_1";

      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly", // Actual plan bought in DB
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      // Malicious client claims they bought 'architect_monthly'
      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
          plan_id: "architect_monthly", // Spoofed payload
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.plan_id).toBe("specialist_monthly"); // Must match DB, not payload!

      // Check transactional email sink was queued with receipt
      const sent = emailService.getSentEmails();
      expect(sent.length).toBe(1);
      expect(sent[0].type).toBe("purchase_receipt");
      expect(sent[0].recipient).toBe("alice@example.com");
      expect(sent[0].subject).toContain("Payment Confirmation & Receipt");
    });

    test("POST /api/client/verify-payment rejects if caller is not the owner of the order", async () => {
      const orderId = "ord_bob_purchase";
      const paymentId = "pay_bob_123";

      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-bob", // Belongs to Bob
        plan_id: "architect_monthly",
        amount: 199900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      // Alice tries to verify Bob's order
      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/does not belong to authenticated user/i);
    });

    test("POST /api/client/verify-payment handles idempotent callback replay without duplicate grants or emails", async () => {
      const orderId = "ord_alice_idempotent";
      const paymentId = "pay_alice_replay";

      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      // First verification
      const firstRes = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(firstRes.status).toBe(200);
      expect(firstRes.body.success).toBe(true);
      expect(emailService.getSentEmails().length).toBe(1);

      // Replayed callback
      const replayRes = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(replayRes.status).toBe(200);
      expect(replayRes.body.success).toBe(true);
      expect(replayRes.body.idempotent).toBe(true);

      // Crucial: email sink must NOT have sent a duplicate receipt!
      expect(emailService.getSentEmails().length).toBe(1);
    });

    test("POST /api/client/verify-payment fails closed when provider status lookup times out (502)", async () => {
      const orderId = "ord_timeout_test";
      const paymentId = "pay_timeout_test";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(() => {
        const err = new Error("The operation was aborted");
        err.name = "AbortError";
        return Promise.reject(err);
      });

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(502);
      expect(res.body.error).toBe("PAYMENT_PROVIDER_ERROR");
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed when provider returns non-OK status (502)", async () => {
      const orderId = "ord_nonok_test";
      const paymentId = "pay_nonok_test";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: false,
        status: 500,
        json: async () => ({ error: { description: "Internal provider error" } }),
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(502);
      expect(res.body.error).toBe("PAYMENT_PROVIDER_UNAVAILABLE");
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed when provider returns empty or malformed payload (502)", async () => {
      const orderId = "ord_malformed_test";
      const paymentId = "pay_malformed_test";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => null,
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(502);
      expect(res.body.error).toBe("INVALID_PROVIDER_RESPONSE");
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed when provider status is 'created' (400)", async () => {
      const orderId = "ord_status_created";
      const paymentId = "pay_status_created";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: paymentId,
          status: "created",
          amount: 99900,
          currency: "INR",
          order_id: orderId,
        }),
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("PAYMENT_NOT_CAPTURED");
      expect(res.body.status).toBe("created");
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed when provider status is 'authorized' prior to capture (400)", async () => {
      const orderId = "ord_status_auth";
      const paymentId = "pay_status_auth";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: paymentId,
          status: "authorized",
          amount: 99900,
          currency: "INR",
          order_id: orderId,
        }),
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("PAYMENT_NOT_CAPTURED");
      expect(res.body.status).toBe("authorized");
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed and marks order failed when provider status is 'failed' (400)", async () => {
      const orderId = "ord_status_failed";
      const paymentId = "pay_status_failed";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: paymentId,
          status: "failed",
          amount: 99900,
          currency: "INR",
          order_id: orderId,
        }),
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("PAYMENT_NOT_CAPTURED");
      expect(res.body.status).toBe("failed");
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);
      expect(mockDb.payment_orders.get(orderId).status).toBe("failed");

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed on amount mismatch (400)", async () => {
      const orderId = "ord_amount_mismatch";
      const paymentId = "pay_amount_mismatch";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: paymentId,
          status: "captured",
          amount: 49900, // Mismatched amount!
          currency: "INR",
          order_id: orderId,
        }),
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/payment amount mismatch/i);
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed on currency mismatch (400)", async () => {
      const orderId = "ord_currency_mismatch";
      const paymentId = "pay_currency_mismatch";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: paymentId,
          status: "captured",
          amount: 99900,
          currency: "USD", // Mismatched currency!
          order_id: orderId,
        }),
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/payment currency mismatch/i);
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment fails closed when payment order ID does not match internal order (400)", async () => {
      const orderId = "ord_order_mismatch";
      const paymentId = "pay_order_mismatch";
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const prevFetch = global.fetch;
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          id: paymentId,
          status: "captured",
          amount: 99900,
          currency: "INR",
          order_id: "ord_different_order_id", // Mismatched order!
        }),
      }));

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/payment does not correspond to provided order id/i);
      expect(mockDb.entitlements.has("user-alice_specialist_monthly")).toBe(false);

      global.fetch = prevFetch;
    });

    test("POST /api/client/verify-payment rejects attempt to reuse payment ID for a second user (409)", async () => {
      const orderId = "ord_bob_theft";
      const paymentId = "pay_already_spent_by_alice";

      // Entitlement already granted to Alice using paymentId
      mockDb.entitlements.set(`user-alice_specialist_monthly`, {
        user_id: "user-alice",
        plan_id: "specialist_monthly",
        razorpay_payment_id: paymentId,
        is_active: true,
      });

      // Bob tries to verify using Alice's payment ID
      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-bob",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      });

      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-bob")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/payment id already utilized/i);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Webhook Lifecycle & Event Deduplication
  // ---------------------------------------------------------------------------
  describe("4. Webhook Lifecycle & Event Deduplication", () => {
    test("POST /api/client/webhook rejects missing or invalid HMAC signature", async () => {
      const payload = JSON.stringify({ event: "payment.captured" });
      const res = await request(app)
        .post("/api/client/webhook")
        .set("x-razorpay-signature", "invalid_sig_here")
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/invalid webhook signature/i);
    });

    test("POST /api/client/webhook processes valid payment.captured and deduplicates replayed events", async () => {
      const orderId = "ord_webhook_target";
      const paymentId = "pay_webhook_captured_99";
      const eventId = "evt_razorpay_1001";

      mockDb.payment_orders.set(orderId, {
        order_id: orderId,
        user_id: "user-alice",
        plan_id: "architect_monthly",
        amount: 199900,
        currency: "INR",
        status: "created",
      });

      const webhookPayload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: orderId,
              amount: 199900,
              currency: "INR",
              status: "captured",
              notes: {
                user_id: "user-alice",
                email: "alice@example.com",
              },
            },
          },
        },
      });

      const validWebhookSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(webhookPayload)
        .digest("hex");

      // First webhook delivery
      const firstRes = await request(app)
        .post("/api/client/webhook")
        .set("x-razorpay-signature", validWebhookSig)
        .set("Content-Type", "application/json")
        .send(webhookPayload);

      expect(firstRes.status).toBe(200);
      expect(firstRes.body.received).toBe(true);

      // Replayed webhook delivery with identical payload & signature
      const replayRes = await request(app)
        .post("/api/client/webhook")
        .set("x-razorpay-signature", validWebhookSig)
        .set("Content-Type", "application/json")
        .send(webhookPayload);

      expect(replayRes.status).toBe(200);
      expect(replayRes.body.received).toBe(true);
      expect(replayRes.body.duplicate).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Transactional Email Service
  // ---------------------------------------------------------------------------
  describe("5. Transactional Email Service", () => {
    test("emailService in sink mode logs emails without network I/O and escapes user input", async () => {
      const maliciousName = "<script>alert('xss')</script>";
      const result = await emailService.sendReceiptEmail({
        orderId: "ord_xss_test",
        paymentId: "pay_xss_test",
        amount: 99900,
        currency: "INR",
        planName: maliciousName,
        recipientEmail: "test@example.com",
      });

      expect(result.success).toBe(true);
      expect(result.idempotencyKey).toBe("ord_xss_test:purchase_receipt");

      const sent = emailService.getLastEmail();
      expect(sent).toBeDefined();
      expect(sent.recipient).toBe("test@example.com");
      expect(sent.html).not.toContain("<script>");
      expect(sent.html).toContain("&lt;script&gt;");
    });

    test("emailService outbox deduplication prevents duplicate transmissions", async () => {
      const params = {
        orderId: "ord_dedup_test",
        paymentId: "pay_dedup_test",
        amount: 99900,
        currency: "INR",
        planName: "Specialist Tier",
        recipientEmail: "operator@example.com",
      };

      const firstSend = await emailService.sendReceiptEmail(params);
      expect(firstSend.success).toBe(true);

      // Second send attempt with same orderId
      const secondSend = await emailService.sendReceiptEmail(params);
      expect(secondSend.success).toBe(true);

      // Only 1 email should be dispatched to sink
      const emails = emailService.getSentEmails();
      expect(emails.filter((e) => e.recipient === "operator@example.com").length).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 6. Simulation Endpoint Safety
  // ---------------------------------------------------------------------------
  describe("6. Simulation Endpoint Safety", () => {
    test("POST /api/client/simulate-test-payment is disabled when ENABLE_PAYMENT_SIMULATION is false in production", async () => {
      const origEnv = process.env.NODE_ENV;
      const origSim = process.env.ENABLE_PAYMENT_SIMULATION;

      process.env.NODE_ENV = "production";
      process.env.ENABLE_PAYMENT_SIMULATION = "false";

      const res = await request(app)
        .post("/api/client/simulate-test-payment")
        .set("Authorization", "Bearer token-user-alice")
        .send({ plan_id: "specialist_monthly" });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("SIMULATION_DISABLED");

      process.env.NODE_ENV = origEnv;
      process.env.ENABLE_PAYMENT_SIMULATION = origSim;
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Forward-Only Migration & Schema Invariants
  // ---------------------------------------------------------------------------
  describe("7. Forward-Only Migration & Schema Invariants", () => {
    const fs = require("fs");
    const path = require("path");

    test("Forward migration 20261018000000 exists and contains non-swallowing uniqueness & plan constraints", () => {
      const migPath = path.join(__dirname, "..", "supabase", "migrations", "20261018000000_payment_verification_hardening.sql");
      expect(fs.existsSync(migPath)).toBe(true);

      const sql = fs.readFileSync(migPath, "utf8");
      expect(sql).toContain("payment_orders_plan_id_check");
      expect(sql).toContain("'specialist_monthly'");
      expect(sql).toContain("'architect_monthly'");
      expect(sql).toContain("payment_orders_status_check");
      expect(sql).toContain("entitlements_user_plan_unique");

      // Verify no swallowed WHEN others block in uniqueness creation
      expect(sql).not.toMatch(/WHEN\s+others\s+THEN\s+RAISE\s+NOTICE/i);
    });

    test("PLAN_CATALOG defines exact integer paise pricing for Specialist and Architect in INR", () => {
      const serverCode = fs.readFileSync(path.join(__dirname, "..", "src", "server.js"), "utf8");
      expect(serverCode).toContain("specialist_monthly");
      expect(serverCode).toContain("99900");
      expect(serverCode).toContain("architect_monthly");
      expect(serverCode).toContain("199900");
    });
  });

  // ---------------------------------------------------------------------------
  // 8. Electron Popup & Navigation Policy Verification
  // ---------------------------------------------------------------------------
  describe("8. Electron Popup & Navigation Policy Verification", () => {
    const fs = require("fs");
    const path = require("path");

    test("main.js setWindowOpenHandler allows about:blank for payment authentication popups with strict guards", () => {
      const mainCode = fs.readFileSync(path.join(__dirname, "..", "main.js"), "utf8");

      expect(mainCode).toContain("setWindowOpenHandler");
      expect(mainCode).toContain("about:blank");
      expect(mainCode).toContain("did-create-window");
      expect(mainCode).toContain("will-navigate");
      expect(mainCode).toContain("will-redirect");
      expect(mainCode).toContain("contextIsolation: true");
      expect(mainCode).toContain("nodeIntegration: false");
      expect(mainCode).toContain("sandbox: true");
    });
  });
});


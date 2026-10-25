/**
 * PentAGI Autonomous Penetration Testing Assessment Suite for Re-Sync
 * 
 * Adapted from PentAGI (vxcontrol/pentagi) Multi-Specialist Architecture:
 * - Lens 1: SEARCHER    — Attack Surface Reconnaissance & Header Exposure
 * - Lens 2: DEVELOPER   — Fuzzing, Type Confusion & Prototype Boundary Probing
 * - Lens 3: ADVISER     — Privilege Escalation (Vertical/Horizontal) & IDOR Probing
 * - Lens 4: MAINTENANCE — Sandbox Execution & Process Boundary Isolation
 * - Lens 5: MEMORIST    — Cryptographic & Financial State Machine Integrity
 * 
 * Execution: npx jest test/pentagi-assessment.test.js
 */

const request = require("supertest");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

// Configure test environment variables before server load
process.env.PORT = "3008";
process.env.NODE_ENV = "test";
process.env.PAYMENT_MODE = "test";
process.env.RAZORPAY_KEY_ID = "rzp_test_PENTAGI_MOCK_KEY";
process.env.RAZORPAY_KEY_SECRET = "mock_secret_pentagi_assessment_pass123";
process.env.SUPABASE_URL = "https://uelikouhbyiflbohnyrv.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "mock_service_role_key_pentagi";
process.env.RESYNC_ADMIN_EMAILS = "meet.pandya106@gmail.com,admin@resync.local";

// Mock Supabase Auth & PostgreSQL client
jest.mock("@supabase/supabase-js", () => {
  const mockFrom = jest.fn((table) => {
    let eqFilter = {};
    const builder = {
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockImplementation((payload) => ({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: { id: "mock-insert-id", ...payload }, error: null }),
        }),
      })),
      update: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ data: {}, error: null }),
      }),
      upsert: jest.fn().mockResolvedValue({ data: { role: "admin" }, error: null }),
      eq: jest.fn().mockImplementation((col, val) => {
        eqFilter[col] = val;
        return builder;
      }),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      single: jest.fn().mockImplementation(() => {
        if (table === "payment_orders") {
          if (eqFilter["order_id"] === "order_user_a") {
            return Promise.resolve({
              data: {
                order_id: "order_user_a",
                user_id: "user-alpha-id",
                plan_id: "specialist_monthly",
                amount: 99900,
                currency: "INR",
                status: "captured",
              },
              error: null,
            });
          }
          if (eqFilter["order_id"] === "order_null_owner") {
            return Promise.resolve({
              data: {
                order_id: "order_null_owner",
                user_id: null,
                plan_id: "specialist_monthly",
                amount: 99900,
                currency: "INR",
                status: "captured",
              },
              error: null,
            });
          }
        }
        if (table === "entitlements") {
          return Promise.resolve({
            data: { plan_id: "specialist_monthly", is_active: true },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: { code: "PGRST116" } });
      }),
      maybeSingle: jest.fn().mockImplementation(() => {
        if (table === "payment_orders") {
          if (eqFilter["order_id"] === "order_user_a") {
            return Promise.resolve({
              data: {
                order_id: "order_user_a",
                user_id: "user-alpha-id",
                plan_id: "specialist_monthly",
                amount: 99900,
                currency: "INR",
                status: "captured",
              },
              error: null,
            });
          }
          if (eqFilter["order_id"] === "order_null_owner") {
            return Promise.resolve({
              data: {
                order_id: "order_null_owner",
                user_id: null,
                plan_id: "specialist_monthly",
                amount: 99900,
                currency: "INR",
                status: "captured",
              },
              error: null,
            });
          }
        }
        if (table === "entitlements") {
          return Promise.resolve({
            data: { plan_id: "specialist_monthly", is_active: true },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
      }),
    };
    return builder;
  });

  const mockGetUser = jest.fn().mockImplementation((token) => {
    // 1. Regular User Alpha
    if (token === "token-user-alpha") {
      return Promise.resolve({
        data: {
          user: {
            id: "user-alpha-id",
            email: "user.alpha@example.com",
            app_metadata: { role: "user" },
            user_metadata: {},
          },
        },
        error: null,
      });
    }
    // 2. Attacker User Beta (attempts horizontal access)
    if (token === "token-user-beta") {
      return Promise.resolve({
        data: {
          user: {
            id: "user-beta-id",
            email: "user.beta@example.com",
            app_metadata: { role: "user" },
            user_metadata: {},
          },
        },
        error: null,
      });
    }
    // 3. Spoofed Metadata Attacker (SEC-VULN-001 vector)
    if (token === "token-spoofed-metadata") {
      return Promise.resolve({
        data: {
          user: {
            id: "attacker-spoof-id",
            email: null, // Null authoritative email
            app_metadata: { role: "user" },
            user_metadata: { email: "meet.pandya106@gmail.com" }, // Spoofed admin email in metadata
          },
        },
        error: null,
      });
    }
    // 4. Legitimate Admin
    if (token === "token-legitimate-admin") {
      return Promise.resolve({
        data: {
          user: {
            id: "admin-master-id",
            email: "meet.pandya106@gmail.com",
            email_confirmed_at: "2026-01-01T00:00:00Z",
            app_metadata: { role: "admin", aal: "aal2" },
            user_metadata: {},
          },
        },
        error: null,
      });
    }
    return Promise.resolve({ data: { user: null }, error: { message: "Invalid session token" } });
  });

  return {
    createClient: jest.fn(() => ({
      auth: { getUser: mockGetUser },
      from: mockFrom,
    })),
  };
});

const app = require("../src/server");
const { getStrippedEnvironment, unpackWorkspaceFiles, createWorkspace } = require("../src/runner/local-sandbox");

describe("PentAGI Security Methodology — Re-Sync Target Assessment", () => {

  // ===========================================================================
  // LENS 1: SEARCHER — Attack Surface Reconnaissance & Header Exposure
  // ===========================================================================
  describe("PentAGI [Searcher] — Attack Surface & Boundary Reconnaissance", () => {
    test("PENTAGI-SRCH-001: Reconnaissance flags framework signature header in health endpoint", async () => {
      const res = await request(app).get("/health");
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("status", "ok");
      // Reconnaissance observation: X-Powered-By is currently emitted by Express
      expect(res.headers["x-powered-by"]).toBe("Express");
    });

    test("PENTAGI-SRCH-002: Protected client endpoints fail-closed against unauthenticated reconnaissance", async () => {
      const protectedRoutes = [
        { path: "/api/client/order-status/order_user_a", method: "get" },
        { path: "/api/client/entitlement", method: "get" },
        { path: "/api/client/claim-admin", method: "post" },
        { path: "/api/client/verify-payment", method: "post" },
      ];

      for (const target of protectedRoutes) {
        const res = await request(app)[target.method](target.path);
        expect([401, 403]).toContain(res.status);
      }
    });

    test("PENTAGI-SRCH-003: Administrative route tree strictly concealed from unauthenticated actors", async () => {
      const adminEndpoints = [
        "/api/admin/metrics",
        "/api/admin/users",
        "/api/admin/system-status",
        "/api/admin/governance/summary",
      ];

      for (const endpoint of adminEndpoints) {
        const res = await request(app).get(endpoint);
        expect(res.status).toBe(401);
      }
    });
  });

  // ===========================================================================
  // LENS 2: DEVELOPER — Fuzzing, Type Confusion & Prototype Boundary Probing
  // ===========================================================================
  describe("PentAGI [Developer] — API Fuzzing & Anomaly Injection", () => {
    test("PENTAGI-DEV-001: Type confusion in JSON parameters safely handled without unhandled exception", async () => {
      const res = await request(app)
        .post("/api/client/create-order")
        .set("Authorization", "Bearer token-user-alpha")
        .send({
          planId: { $ne: null }, // Object type injection
          amount: ["99900", "0"], // Array type injection
        });

      // Must be safely rejected with 400 Bad Request, never 500 Unhandled Exception
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("error");
    });

    test("PENTAGI-DEV-002: Prototype pollution keys do not corrupt global Object prototype", async () => {
      const pollutionPayload = JSON.parse(
        '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"planId":"invalid_plan"}'
      );

      const res = await request(app)
        .post("/api/client/create-order")
        .set("Authorization", "Bearer token-user-alpha")
        .send(pollutionPayload);

      expect(res.status).toBe(400);
      expect(({}).polluted).toBeUndefined();
    });

    test("PENTAGI-DEV-003: Evaluator rejects malformed submission bodies lacking required fields", async () => {
      const res = await request(app)
        .post("/api/client/submissions/evaluate")
        .set("Authorization", "Bearer token-user-alpha")
        .send({
          challengeId: "",
          code: null,
          language: 12345,
        });

      expect([400, 422]).toContain(res.status);
    });

    test("PENTAGI-DEV-004: Fuzzing unparsed body on evaluate endpoint documents unhandled destructure 500", async () => {
      // Sending request without JSON body headers triggers destructuring on undefined req.body
      const res = await request(app)
        .post("/api/client/submissions/evaluate")
        .set("Content-Type", "text/plain")
        .send("raw-unparsed-text");

      // Documents that missing body object triggers 500 internal error in catch block
      expect(res.status).toBe(500);
      expect(res.body.error).toMatch(/evaluation service failed/i);
    });
  });

  // ===========================================================================
  // LENS 3: ADVISER — Privilege Escalation & Access Control (IDOR / BOLA)
  // ===========================================================================
  describe("PentAGI [Adviser] — Privilege Escalation & IDOR Testing", () => {
    test("PENTAGI-ADV-001: Horizontal IDOR check — User Beta cannot access User Alpha's order", async () => {
      // User Beta attempts to read order belonging to User Alpha
      const res = await request(app)
        .get("/api/client/order-status/order_user_a")
        .set("Authorization", "Bearer token-user-beta");

      // Must strictly deny access (403 Forbidden)
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/access denied/i);
    });

    test("PENTAGI-ADV-002: User Alpha can legitimately view their own order", async () => {
      const res = await request(app)
        .get("/api/client/order-status/order_user_a")
        .set("Authorization", "Bearer token-user-alpha");

      expect(res.status).toBe(200);
      expect(res.body.order_id).toBe("order_user_a");
      expect(res.body.plan_id).toBe("specialist_monthly");
    });

    test("PENTAGI-ADV-003: Vertical Escalation Test — Regular user cannot access administrative telemetry", async () => {
      const res = await request(app)
        .get("/api/admin/metrics")
        .set("Authorization", "Bearer token-user-alpha");

      expect(res.status).toBe(403);
    });

    test("PENTAGI-ADV-004: SEC-VULN-001 Verification — Demonstrates vulnerability where user_metadata bypasses admin check", async () => {
      // Attacker has NO authoritative top-level email, but injects allowlisted email into user_metadata
      const res = await request(app)
        .post("/api/client/claim-admin")
        .set("Authorization", "Bearer token-spoofed-metadata");

      // Verification: because of user_metadata fallback, server treats account as admin (status 200)
      // This directly demonstrates the exploitability of SEC-VULN-001
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.role).toBe("admin");
    });

    test("PENTAGI-ADV-005: SEC-DEF-002 Verification — Demonstrates IDOR vulnerability on null-owner order", async () => {
      // User Beta requests order where order.user_id is null
      const res = await request(app)
        .get("/api/client/order-status/order_null_owner")
        .set("Authorization", "Bearer token-user-beta");

      // Verification: because order.user_id is null, (order.user_id && order.user_id !== userId) evaluates to null/false
      // skipping the 403 authorization check and exposing the order (status 200)
      // This directly demonstrates the finding SEC-DEF-002
      expect(res.status).toBe(200);
      expect(res.body.order_id).toBe("order_null_owner");
    });
  });

  // ===========================================================================
  // LENS 4: MAINTENANCE — Sandbox Execution & Process Boundary Isolation
  // ===========================================================================
  describe("PentAGI [Maintenance] — Sandbox Isolation & Environment Leakage Defense", () => {
    test("PENTAGI-MNT-001: getStrippedEnvironment strips all parent cloud secrets and API credentials", () => {
      // Inject synthetic secrets into process.env
      process.env.SUPABASE_SERVICE_ROLE_KEY = "super_secret_supabase_admin_key";
      process.env.RAZORPAY_KEY_SECRET = "super_secret_razorpay_gateway_key";
      process.env.RESEND_API_KEY = "re_super_secret_resend_token";
      process.env.AWS_SECRET_ACCESS_KEY = "aws_secret_key_12345";

      const stripped = getStrippedEnvironment();

      // Verify that NONE of the sensitive variables are present in the child process environment
      expect(stripped.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
      expect(stripped.RAZORPAY_KEY_SECRET).toBeUndefined();
      expect(stripped.RESEND_API_KEY).toBeUndefined();
      expect(stripped.AWS_SECRET_ACCESS_KEY).toBeUndefined();

      // Standard OS execution variables must be preserved for compilation
      expect(stripped.PATH || stripped.Path).toBeDefined();
    });

    test("PENTAGI-MNT-002: unpackWorkspaceFiles rejects path traversal and jailbreak payloads", () => {
      const workspace = createWorkspace();
      try {
        const maliciousFiles = {
          "../../outside.txt": "compromised",
          "../evil.bat": "calc.exe",
          "nested/../../traversal.txt": "compromised",
          "valid_test.js": "console.log('valid');",
        };

        // Unpack files
        unpackWorkspaceFiles(workspace.workspaceDir, maliciousFiles);

        // Valid file should exist in workspace
        expect(fs.existsSync(path.join(workspace.workspaceDir, "valid_test.js"))).toBe(true);

        // Traversal files outside workspace MUST NOT exist
        expect(fs.existsSync(path.join(workspace.workspaceDir, "..", "outside.txt"))).toBe(false);
        expect(fs.existsSync(path.join(workspace.workspaceDir, "..", "evil.bat"))).toBe(false);
      } finally {
        workspace.cleanup();
      }
    });
  });

  // ===========================================================================
  // LENS 5: MEMORIST — Cryptographic & Financial State Machine Integrity
  // ===========================================================================
  describe("PentAGI [Memorist] — Cryptographic Integrity & Tamper Resilience", () => {
    test("PENTAGI-MEM-001: verify-payment safely rejects forged signatures without buffer length exception", async () => {
      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer token-user-alpha")
        .send({
          razorpay_order_id: "order_mock_test_123",
          razorpay_payment_id: "pay_mock_test_456",
          razorpay_signature: "mismatched_short_sig",
        });

      // Must reject with 400 Bad Request, NOT throw an unhandled 500 RangeError
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/signature/i);
    });

    test("PENTAGI-MEM-002: create-order enforces server-authoritative catalog pricing", async () => {
      let interceptedPayload = null;
      const originalFetch = global.fetch;

      global.fetch = jest.fn().mockImplementation((url, opts) => {
        if (typeof url === "string" && url.includes("razorpay.com")) {
          interceptedPayload = JSON.parse(opts.body);
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                id: "order_mock_authoritative",
                amount: interceptedPayload.amount,
                currency: interceptedPayload.currency,
                status: "created",
              }),
          });
        }
        return originalFetch(url, opts);
      });

      try {
        const res = await request(app)
          .post("/api/client/create-order")
          .set("Authorization", "Bearer token-user-alpha")
          .send({
            planId: "specialist_monthly",
            amount: 100, // Client attempts to pay ₹1.00 (100 paise) instead of ₹999.00 (99900 paise)
            currency: "USD", // Client attempts currency substitution
          });

        expect(res.status).toBe(200);
        // Server MUST enforce canonical catalog price (99900 paise INR), completely ignoring client-supplied amount
        expect(interceptedPayload.amount).toBe(99900);
        expect(interceptedPayload.currency).toBe("INR");
      } finally {
        global.fetch = originalFetch;
      }
    });
  });

});

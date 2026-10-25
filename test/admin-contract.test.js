/**
 * Re-Sync Admin API Contract & Protocol Test Suite
 * Validates F-12 canonical error envelopes, HTTP response headers,
 * Cache-Control: no-store (S11), X-Request-Id tracking, and CORS / Content-Type enforcement (F-29).
 */

const request = require("supertest");

// Mock Supabase
jest.mock("@supabase/supabase-js", () => {
  const { adminTokenAal2 } = require("./admin-test-tokens");

  const mockFrom = jest.fn(() => ({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ single: jest.fn().mockResolvedValue({ data: { id: "audit-123" }, error: null }) }) }),
    update: jest.fn().mockReturnValue({ eq: jest.fn().mockResolvedValue({ data: {}, error: null }) }),
    upsert: jest.fn().mockResolvedValue({ data: {}, error: null }),
    eq: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest.fn().mockResolvedValue({ data: [], count: 0, error: null }),
    single: jest.fn().mockResolvedValue({ data: { role: "admin" }, error: null }),
  }));

  const mockGetUser = jest.fn().mockImplementation((token) => {
    if (token === adminTokenAal2 || token === "admin-token-aal2") {
      return Promise.resolve({
        data: {
          user: {
            id: "admin-user-456",
            app_metadata: { role: "admin", aal: "aal2" },
            user_metadata: {},
            aal: "aal2",
            last_sign_in_at: new Date().toISOString(),
          },
        },
        error: null,
      });
    }
    return Promise.resolve({ data: { user: null }, error: { message: "Invalid token" } });
  });

  return {
    createClient: jest.fn(() => ({
      auth: { getUser: mockGetUser },
      from: mockFrom,
    })),
  };
});

const { adminTokenAal2 } = require("./admin-test-tokens");
const app = require("../src/server");

describe("Admin API Contract, Headers & Protocol Enforcement", () => {
  const adminAuth = { Authorization: `Bearer ${adminTokenAal2}` };

  beforeAll(() => {
    process.env.RESYNC_ADMIN_ENABLED = "true";
  });

  // ---------------------------------------------------------------------------
  // F-12: Error Envelope Standard
  // ---------------------------------------------------------------------------
  describe("F-12: Standardized Error Envelope Structure", () => {
    test("F-12: Unauthenticated error conforms to { error, message }", async () => {
      const res = await request(app).get("/api/admin/me");
      expect(res.status).toBe(401);
      expect(res.body).toHaveProperty("error", "UNAUTHENTICATED");
      expect(typeof res.body.message).toBe("string");
    });

    test("F-12: Validation error conforms to { error, message, details? }", async () => {
      const res = await request(app)
        .get("/api/admin/users/not-a-valid-uuid")
        .set(adminAuth);
      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("error", "VALIDATION_ERROR");
      expect(typeof res.body.message).toBe("string");
    });

    test("F-12: 404 response on unmounted admin path returns standardized shape", async () => {
      const res = await request(app)
        .get("/api/admin/non-existent-subpath")
        .set(adminAuth);
      expect(res.status).toBe(404);
      expect(res.body).toHaveProperty("error");
    });
  });

  // ---------------------------------------------------------------------------
  // S11 & Protocol: Cache-Control & Request ID Tracking
  // ---------------------------------------------------------------------------
  describe("Response Headers & Anti-Caching Invariants", () => {
    test("S11 & Contract: Admin responses mandate Cache-Control: no-store", async () => {
      const res = await request(app).get("/api/admin/overview").set(adminAuth);
      expect(res.status).toBe(200);
      expect(res.headers["cache-control"]).toMatch(/no-store/i);
    });

    test("Contract: Responses include a valid normalized X-Request-Id header", async () => {
      const customRequestId = "12345678-1234-4234-8234-123456789abc";
      const res = await request(app)
        .get("/api/admin/system/health")
        .set(adminAuth)
        .set("X-Request-Id", customRequestId);

      expect(res.status).toBe(200);
      expect(res.headers["x-request-id"]).toBe(customRequestId);
    });

    test("Contract: Malicious CRLF characters in X-Request-Id are rejected and fallback is used", () => {
      const { normalizeRequestId } = require("../src/admin/errors");
      const injectedHeader = "req-123\r\nInjected-Header: evil\nAnother: bad";
      const cleaned = normalizeRequestId(injectedHeader, () => "fallback-generated-uuid");

      expect(cleaned).toBe("fallback-generated-uuid");

      const validId = "valid-req-id-123456789";
      expect(normalizeRequestId(validId)).toBe(validId);
    });
  });

  // ---------------------------------------------------------------------------
  // F-29: Content-Type & CORS Policy Enforcement
  // ---------------------------------------------------------------------------
  describe("F-29: Content-Type & CORS Safety Rules", () => {
    test("F-29: Non-JSON payload on mutation endpoint returns 415", async () => {
      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set(adminAuth)
        .set("Content-Type", "text/plain")
        .send("role=specialist&reason=testing");

      expect(res.status).toBe(415);
      expect(res.body.error).toBe("UNSUPPORTED_MEDIA_TYPE");
    });

    test("F-29: Mutation request missing body returns 400", async () => {
      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set(adminAuth)
        .set("Content-Type", "application/json");

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("VALIDATION_ERROR");
    });

    test("F-29: CORS preflight from untrusted origin does not grant wildcard credentials", async () => {
      const res = await request(app)
        .options("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set("Origin", "https://attacker.example.com")
        .set("Access-Control-Request-Method", "PUT");

      const allowOrigin = res.headers["access-control-allow-origin"];
      expect(allowOrigin).not.toBe("*");
      expect(allowOrigin).not.toBe("https://attacker.example.com");
    });
  });
});

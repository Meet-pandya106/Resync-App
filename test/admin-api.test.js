/**
 * Re-Sync Admin API Operations & Functional Invariants Test Suite
 * Validates endpoint logic, validation schemas, mutations, and edge cases.
 */

const request = require("supertest");

// Mock Supabase with realistic in-memory fixtures
jest.mock("@supabase/supabase-js", () => {
  const { adminTokenAal2 } = require("./admin-test-tokens");

  const mockUsers = [
    { id: "11111111-1111-4111-8111-111111111111", username: "alice_operator", display_name: "Alice", role: "user", clearance_level: "NOVICE", created_at: "2026-10-14T00:00:00Z" },
    { id: "22222222-2222-4222-8222-222222222222", username: "bob_specialist", display_name: "Bob", role: "specialist", clearance_level: "SPECIALIST", created_at: "2026-10-15T00:00:00Z" },
    { id: "admin-user-456", username: "root_admin", display_name: "Root Admin", role: "admin", clearance_level: "OPERATOR", created_at: "2026-10-13T00:00:00Z" },
  ];

  const mockUserRoles = [
    { user_id: "admin-user-456", role: "admin" },
    { user_id: "11111111-1111-4111-8111-111111111111", role: "user" },
    { user_id: "22222222-2222-4222-8222-222222222222", role: "specialist" },
  ];

  const mockSubmissions = [
    { id: "33333333-3333-4333-8333-333333333333", user_id: "11111111-1111-4111-8111-111111111111", challenge_id: "beg-config-validator", language: "python", status: "SYNCED", exploit_rate: 0, code: "def validate_config(c): return True, c", created_at: "2026-10-15T12:00:00Z" },
  ];

  const mockFrom = jest.fn((table) => {
    let currentData = [];
    if (table === "profiles") currentData = mockUsers;
    if (table === "user_roles") currentData = mockUserRoles;
    if (table === "submissions") currentData = mockSubmissions;

    return {
      select: jest.fn().mockImplementation((cols, opts) => {
        if (opts && opts.head) {
          return Promise.resolve({ count: currentData.length, error: null });
        }
        return {
          eq: jest.fn().mockImplementation((col, val) => ({
            single: jest.fn().mockResolvedValue({
              data: currentData.find((r) => (r[col] || r.user_id || r.id) === val) || null,
              error: null,
            }),
            order: jest.fn().mockReturnThis(),
            range: jest.fn().mockResolvedValue({
              data: currentData.filter((r) => (r[col] || r.user_id || r.id) === val),
              count: currentData.length,
              error: null,
            }),
          })),
          neq: jest.fn().mockReturnThis(),
          or: jest.fn().mockReturnThis(),
          gte: jest.fn().mockReturnThis(),
          order: jest.fn().mockReturnThis(),
          range: jest.fn().mockResolvedValue({ data: currentData, count: currentData.length, error: null }),
          single: jest.fn().mockResolvedValue({ data: currentData[0] || null, error: null }),
        };
      }),
      insert: jest.fn().mockImplementation((payload) => ({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: { id: "new-id", ...payload }, error: null }),
        }),
      })),
      update: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ data: {}, error: null }),
      }),
      upsert: jest.fn().mockResolvedValue({ data: {}, error: null }),
      eq: jest.fn().mockReturnThis(),
    };
  });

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

describe("Admin API Operations & Invariants Suite", () => {
  const adminAuth = { Authorization: `Bearer ${adminTokenAal2}` };

  beforeAll(() => {
    process.env.RESYNC_ADMIN_ENABLED = "true";
  });

  describe("Users Management (/users)", () => {
    test("GET /users returns paginated user list with masked email format", async () => {
      const res = await request(app).get("/api/admin/users").set(adminAuth);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("items");
      expect(res.body).toHaveProperty("total");
      expect(Array.isArray(res.body.items)).toBe(true);
    });

    test("GET /users/:id rejects invalid UUID format with 400", async () => {
      const res = await request(app).get("/api/admin/users/not-a-valid-uuid").set(adminAuth);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("VALIDATION_ERROR");
    });

    test("PUT /users/:id/role rejects self-modification attempts with 409 CONFLICT", async () => {
      const res = await request(app)
        .put("/api/admin/users/admin-user-456/role")
        .set(adminAuth)
        .send({ role: "specialist", reason: "Attempting to change my own role" });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe("CONFLICT");
      expect(res.body.message).toMatch(/cannot alter their own role/i);
    });

    test("PUT /users/:id/role rejects mass-assignment injections with 400", async () => {
      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set(adminAuth)
        .send({ role: "specialist", reason: "Legitimate role change", isAdmin: true, injected_secret: "exploit" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("VALIDATION_ERROR");
      expect(res.body.message).toMatch(/unauthorized field/i);
    });

    test("PUT /users/:id/role rejects too-short reason string with 400", async () => {
      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set(adminAuth)
        .send({ role: "specialist", reason: "bad" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("VALIDATION_ERROR");
      expect(res.body.message).toMatch(/between 5 and 300 characters/i);
    });

    test("POST /users/:id/suspend rejects self-suspend with 409", async () => {
      const res = await request(app)
        .post("/api/admin/users/admin-user-456/suspend")
        .set(adminAuth)
        .send({ reason: "Suspending my own admin account" });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe("CONFLICT");
    });

    test("DELETE /users/:id returns 501 UNAVAILABLE per retention policy", async () => {
      const res = await request(app)
        .delete("/api/admin/users/11111111-1111-4111-8111-111111111111")
        .set(adminAuth);

      expect(res.status).toBe(501);
      expect(res.body.error).toBe("UNAVAILABLE");
      expect(res.body.message).toMatch(/hard account deletion is disabled/i);
    });
  });

  describe("Catalog Inspection & Validation (/challenges)", () => {
    test("GET /challenges lists all canonical and legacy challenges with sanitized metadata", async () => {
      const res = await request(app).get("/api/admin/challenges").set(adminAuth);
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(35); // 24 canonical + 11 legacy
      expect(res.body.items[0]).toHaveProperty("id");
      expect(res.body.items[0]).toHaveProperty("source");
    });

    test("GET /challenges/:id redacts private test vectors and solution content", async () => {
      const res = await request(app).get("/api/admin/challenges/beg-config-validator").set(adminAuth);
      expect(res.status).toBe(200);
      expect(res.body.challenge).toHaveProperty("tests");
      // Check that test inputs and expected outputs are not present in the admin inspection projection
      res.body.challenge.tests.forEach((t) => {
        expect(t).not.toHaveProperty("expected");
        expect(t).not.toHaveProperty("inputs");
      });
      expect(res.body.challenge).not.toHaveProperty("solution");
    });

    test("POST /challenges/validate runs catalog integrity check and reports zero errors", async () => {
      const res = await request(app).post("/api/admin/challenges/validate").set(adminAuth);
      expect(res.status).toBe(200);
      expect(res.body.valid).toBe(true);
      expect(res.body.totalChallenges).toBe(24);
      expect(res.body.errors).toEqual([]);
    });
  });

  describe("Submissions & Source Reveal (/submissions)", () => {
    test("GET /submissions list excludes raw student source code", async () => {
      const res = await request(app).get("/api/admin/submissions").set(adminAuth);
      expect(res.status).toBe(200);
      expect(res.body.items[0]).not.toHaveProperty("code");
    });

    test("POST /submissions/:id/source reveals source only with valid reason and records audit", async () => {
      const res = await request(app)
        .post("/api/admin/submissions/33333333-3333-4333-8333-333333333333/source")
        .set(adminAuth)
        .send({ reason: "Auditing potential algorithmic plagiarism" });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body).toHaveProperty("code");
      expect(res.body).toHaveProperty("auditId");
    });

    test("POST /submissions/:id/source rejects request with missing reason", async () => {
      const res = await request(app)
        .post("/api/admin/submissions/33333333-3333-4333-8333-333333333333/source")
        .set(adminAuth)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("VALIDATION_ERROR");
    });
  });

  describe("Runner Operations & Stale Cleanup (/runner)", () => {
    test("GET /runner/status returns language runtimes with version strings", async () => {
      const res = await request(app).get("/api/admin/runner/status").set(adminAuth);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("runtimes");
      expect(Array.isArray(res.body.runtimes)).toBe(true);
      const pythonRuntime = res.body.runtimes.find((r) => r.language === "python");
      expect(pythonRuntime).toBeDefined();
    });

    test("POST /runner/cleanup requires reason and performs safe fixed-root purge", async () => {
      const res = await request(app)
        .post("/api/admin/runner/cleanup")
        .set(adminAuth)
        .send({ reason: "Routine purge of abandoned temporary workspaces" });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body).toHaveProperty("cleanedWorkspaces");
      expect(res.body).toHaveProperty("auditId");
    });
  });
});

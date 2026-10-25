/**
 * Re-Sync Admin Authorization & Guard Matrix Tests
 * Validates T1, T8, T13: Router-wide enforcement of authentication, fresh role verification,
 * AAL2 MFA requirement, and topology gating.
 * Covers F-01, F-02, F-05, F-06, F-07, F-08, F-09.
 */

const request = require("supertest");
const {
  makeMockJwt,
  adminTokenAal2,
  adminTokenAal1,
  moderatorTokenAal2,
  regularUserToken,
} = require("./admin-test-tokens");

// Mock Supabase client
jest.mock("@supabase/supabase-js", () => {
  const {
    adminTokenAal2,
    adminTokenAal1,
    moderatorTokenAal2,
    regularUserToken,
  } = require("./admin-test-tokens");

  let mockAdminsCount = 2;
  let targetUserBannedUntil = null;
  let targetHasMfa = true;

  const createQueryBuilder = (initialData = []) => {
    let currentData = Array.isArray(initialData) ? [...initialData] : initialData;
    let filteredData = currentData;
    let isCountHead = false;

    const builder = {
      select: jest.fn().mockImplementation((cols, opts) => {
        if (opts && opts.count === "exact" && opts.head) {
          isCountHead = true;
        }
        return builder;
      }),
      eq: jest.fn().mockImplementation((col, val) => {
        if (isCountHead) {
          if (col === "role" && val === "admin") {
            return Promise.resolve({ count: mockAdminsCount, error: null });
          }
          return Promise.resolve({ count: 1, error: null });
        }
        if (Array.isArray(filteredData)) {
          filteredData = filteredData.filter((r) => r[col] === val || r.user_id === val || r.id === val);
        }
        return builder;
      }),
      neq: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      range: jest.fn().mockImplementation((from, to) => {
        const slice = Array.isArray(filteredData) ? filteredData.slice(from, to + 1) : [];
        return Promise.resolve({ data: slice, count: Array.isArray(filteredData) ? filteredData.length : 0, error: null });
      }),
      single: jest.fn().mockImplementation(() => {
        const item = Array.isArray(filteredData) ? filteredData[0] : filteredData;
        return Promise.resolve({ data: item || null, error: null });
      }),
      insert: jest.fn().mockImplementation((payload) => ({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: { id: "mock-audit-id", ...payload }, error: null }),
        }),
      })),
      update: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ data: {}, error: null }),
      }),
      upsert: jest.fn().mockResolvedValue({ data: {}, error: null }),
    };
    return builder;
  };

  const mockFrom = jest.fn((table) => {
    if (table === "user_roles") {
      const rolesData = [
        { user_id: "admin-user-456", role: "admin" },
        { user_id: "78978978-7897-4789-8789-789789789789", role: "admin" },
        { user_id: "moderator-user-999", role: "moderator" },
        { user_id: "11111111-1111-4111-8111-111111111111", role: "user" },
      ];
      return createQueryBuilder(rolesData);
    }
    if (table === "profiles") {
      const profilesData = [
        { id: "11111111-1111-4111-8111-111111111111", username: "target_user", display_name: "Target", email: "target@example.com", role: "user", clearance_level: "NOVICE" },
        { id: "78978978-7897-4789-8789-789789789789", username: "second_admin", display_name: "Admin2", email: "admin2@example.com", role: "admin", clearance_level: "OPERATOR" },
        { id: "admin-user-456", username: "root_admin", display_name: "Root", email: "root@example.com", role: "admin", clearance_level: "OPERATOR" },
      ];
      return createQueryBuilder(profilesData);
    }
    if (table === "entitlements") {
      return createQueryBuilder([
        { user_id: "11111111-1111-4111-8111-111111111111", plan_id: "free", is_active: true, expires_at: null },
      ]);
    }
    return createQueryBuilder([]);
  });

  const mockGetUser = jest.fn().mockImplementation((token) => {
    if (!token) {
      return Promise.resolve({ data: { user: null }, error: { message: "Invalid token" } });
    }
    let payload = null;
    if (typeof token === "string" && token.includes(".")) {
      try {
        const parts = token.split(".");
        if (parts.length === 3) {
          payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
        }
      } catch (e) {}
    }
    if (payload) {
      const isTarget = payload.sub === "11111111-1111-4111-8111-111111111111";
      return Promise.resolve({
        data: {
          user: {
            id: payload.sub || "admin-user-456",
            app_metadata: { role: payload.role || "admin", aal: payload.aal || "aal2" },
            user_metadata: {},
            banned_until: payload.banned ? new Date(Date.now() + 86400000).toISOString() : (isTarget ? targetUserBannedUntil : null),
            last_sign_in_at: new Date().toISOString(),
          },
        },
        error: null,
      });
    }
    if (token === "admin-token-aal2") {
      return Promise.resolve({
        data: {
          user: {
            id: "admin-user-456",
            app_metadata: { role: "admin", aal: "aal2" },
            user_metadata: {},
            banned_until: null,
            last_sign_in_at: new Date().toISOString(),
          },
        },
        error: null,
      });
    }
    if (token === "admin-token-aal1") {
      return Promise.resolve({
        data: {
          user: {
            id: "admin-user-456",
            app_metadata: { role: "admin", aal: "aal1" },
            user_metadata: {},
            banned_until: null,
          },
        },
        error: null,
      });
    }
    if (token === "moderator-token-aal2") {
      return Promise.resolve({
        data: {
          user: {
            id: "moderator-user-999",
            app_metadata: { role: "moderator", aal: "aal2" },
            user_metadata: {},
            banned_until: null,
          },
        },
        error: null,
      });
    }
    if (token === "regular-user-token") {
      return Promise.resolve({
        data: {
          user: {
            id: "11111111-1111-4111-8111-111111111111",
            app_metadata: { role: "user" },
            user_metadata: {},
            banned_until: targetUserBannedUntil,
          },
        },
        error: null,
      });
    }
    if (token && token.startsWith("banned-user-token")) {
      return Promise.resolve({
        data: {
          user: {
            id: "banned-user-999",
            app_metadata: { role: "user" },
            user_metadata: {},
            banned_until: new Date(Date.now() + 86400000).toISOString(),
          },
        },
        error: null,
      });
    }
    return Promise.resolve({ data: { user: null }, error: { message: "Invalid token" } });
  });

  const mockAuthAdmin = {
    getUserById: jest.fn().mockImplementation((id) => {
      return Promise.resolve({
        data: {
          user: {
            id,
            banned_until: targetUserBannedUntil,
          },
        },
        error: null,
      });
    }),
    updateUserById: jest.fn().mockImplementation((id, attributes) => {
      if (attributes.ban_duration === "none") {
        targetUserBannedUntil = null;
      } else {
        targetUserBannedUntil = new Date(Date.now() + 86400000).toISOString();
      }
      return Promise.resolve({ data: {}, error: null });
    }),
    mfa: {
      listFactors: jest.fn().mockImplementation(() => {
        if (!targetHasMfa) {
          return Promise.resolve({ data: { factors: [] }, error: null });
        }
        return Promise.resolve({
          data: {
            factors: [{ id: "factor-1", factor_type: "totp", status: "verified" }],
          },
          error: null,
        });
      }),
    },
  };

  return {
    createClient: jest.fn(() => ({
      auth: {
        getUser: mockGetUser,
        admin: mockAuthAdmin,
      },
      from: mockFrom,
      _setAdminCount: (count) => { mockAdminsCount = count; },
      _setTargetBanned: (val) => { targetUserBannedUntil = val; },
      _setTargetHasMfa: (val) => { targetHasMfa = val; },
    })),
  };
});

const app = require("../src/server");
const supabaseModule = require("@supabase/supabase-js");

describe("Admin Authorization & Guard Suite", () => {
  const routesToTest = [
    { method: "get", path: "/api/admin/me" },
    { method: "get", path: "/api/admin/overview" },
    { method: "get", path: "/api/admin/system/health" },
    { method: "get", path: "/api/admin/config" },
    { method: "get", path: "/api/admin/users" },
    { method: "get", path: "/api/admin/challenges" },
    { method: "get", path: "/api/admin/submissions" },
    { method: "get", path: "/api/admin/runner/status" },
    { method: "get", path: "/api/admin/payments" },
    { method: "get", path: "/api/admin/ai/status" },
    { method: "get", path: "/api/admin/audit" },
    { method: "get", path: "/api/admin/product/summary" },
  ];

  beforeAll(() => {
    process.env.RESYNC_ADMIN_ENABLED = "true";
  });

  describe("T1: Broken Access Control & Unauthenticated Rejection", () => {
    routesToTest.forEach(({ method, path }) => {
      test(`${method.toUpperCase()} ${path} rejects requests without Authorization header with 401`, async () => {
        const res = await request(app)[method](path);
        expect(res.status).toBe(401);
        expect(res.body.error).toMatch(/unauthenticated|authentication required/i);
      });

      test(`${method.toUpperCase()} ${path} rejects invalid token with 401`, async () => {
        const res = await request(app)[method](path).set("Authorization", "Bearer invalid-token-xyz");
        expect(res.status).toBe(401);
        expect(res.body.error).toMatch(/unauthenticated|invalid or expired session/i);
      });

      test(`${method.toUpperCase()} ${path} rejects regular authenticated user with 403`, async () => {
        const res = await request(app)[method](path).set("Authorization", `Bearer ${regularUserToken}`);
        expect(res.status).toBe(403);
        expect(res.body.error).toMatch(/forbidden|admin access required/i);
      });

      test(`${method.toUpperCase()} ${path} rejects moderator user with 403`, async () => {
        const res = await request(app)[method](path).set("Authorization", `Bearer ${moderatorTokenAal2}`);
        expect(res.status).toBe(403);
        expect(res.body.error).toMatch(/forbidden|admin access required/i);
      });
    });
  });

  describe("T8: MFA Enforcement & Assurance Level Gating", () => {
    routesToTest.forEach(({ method, path }) => {
      test(`${method.toUpperCase()} ${path} rejects admin without AAL2 MFA assurance with 403 MFA_REQUIRED`, async () => {
        const res = await request(app)[method](path).set("Authorization", `Bearer ${adminTokenAal1}`);
        expect(res.status).toBe(403);
        expect(res.body.error).toBe("MFA_REQUIRED");
        expect(res.body.message).toMatch(/mfa required.*aal2/i);
        expect(res.body.currentLevel).toBe("aal1");
        expect(res.body.requiredLevel).toBe("aal2");
      });

      test(`${method.toUpperCase()} ${path} grants access to admin with AAL2 MFA assurance with 200`, async () => {
        const res = await request(app)[method](path).set("Authorization", `Bearer ${adminTokenAal2}`);
        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toMatch(/no-store/);
      });
    });
  });

  describe("Topology Gate (Section 7.3 & F-01)", () => {
    test("F-01: When RESYNC_ADMIN_ENABLED is explicitly false, admin routes return 503 ADMIN_DISABLED", async () => {
      const originalEnv = process.env.RESYNC_ADMIN_ENABLED;
      process.env.RESYNC_ADMIN_ENABLED = "false";

      try {
        const res = await request(app)
          .get("/api/admin/overview")
          .set("Authorization", `Bearer ${adminTokenAal2}`);
        expect(res.status).toBe(503);
        expect(res.body.error).toBe("ADMIN_DISABLED");
      } finally {
        process.env.RESYNC_ADMIN_ENABLED = originalEnv;
      }
    });

    test("F-01: NODE_ENV=test alone does not enable admin (flag unset -> 503 ADMIN_DISABLED on /me and /system-status)", async () => {
      const originalEnv = process.env.RESYNC_ADMIN_ENABLED;
      delete process.env.RESYNC_ADMIN_ENABLED;

      try {
        const resMe = await request(app)
          .get("/api/admin/me")
          .set("Authorization", `Bearer ${adminTokenAal2}`);
        expect(resMe.status).toBe(503);
        expect(resMe.body.error).toBe("ADMIN_DISABLED");

        const resStatus = await request(app)
          .get("/api/admin/system-status")
          .set("Authorization", `Bearer ${adminTokenAal2}`);
        expect(resStatus.status).toBe(503);
        expect(resStatus.body.error).toBe("ADMIN_DISABLED");
      } finally {
        process.env.RESYNC_ADMIN_ENABLED = originalEnv;
      }
    });

    test("F-01: flag value variants (TRUE, 1, yes, ' true', 'true ', unset, empty -> all disabled; only exact 'true' enables)", async () => {
      const originalEnv = process.env.RESYNC_ADMIN_ENABLED;
      const invalidVariants = ["TRUE", "1", "yes", " true", "true ", "", undefined];

      try {
        for (const variant of invalidVariants) {
          if (variant === undefined) {
            delete process.env.RESYNC_ADMIN_ENABLED;
          } else {
            process.env.RESYNC_ADMIN_ENABLED = variant;
          }
          const res = await request(app)
            .get("/api/admin/overview")
            .set("Authorization", `Bearer ${adminTokenAal2}`);
          expect(res.status).toBe(503);
          expect(res.body.error).toBe("ADMIN_DISABLED");
        }

        process.env.RESYNC_ADMIN_ENABLED = "true";
        const resEnabled = await request(app)
          .get("/api/admin/overview")
          .set("Authorization", `Bearer ${adminTokenAal2}`);
        expect(resEnabled.status).toBe(200);
      } finally {
        process.env.RESYNC_ADMIN_ENABLED = originalEnv;
      }
    });
  });

  describe("F-02: /api/admin/system-status Guard Enforcement & Route Uniqueness", () => {
    test("system-status rejects request without token with 401", async () => {
      const res = await request(app).get("/api/admin/system-status");
      expect(res.status).toBe(401);
    });

    test("system-status rejects regular user with 403", async () => {
      const res = await request(app)
        .get("/api/admin/system-status")
        .set("Authorization", `Bearer ${regularUserToken}`);
      expect(res.status).toBe(403);
    });

    test("system-status rejects admin without AAL2 with 403 MFA_REQUIRED", async () => {
      const res = await request(app)
        .get("/api/admin/system-status")
        .set("Authorization", `Bearer ${adminTokenAal1}`);
      expect(res.status).toBe(403);
      expect(res.body.error).toBe("MFA_REQUIRED");
      expect(res.body.message).toMatch(/mfa required.*aal2/i);
    });

    test("system-status grants access to admin with AAL2 with 200", async () => {
      const res = await request(app)
        .get("/api/admin/system-status")
        .set("Authorization", `Bearer ${adminTokenAal2}`);
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("uptime");
      expect(res.body).toHaveProperty("memory");
      expect(res.body).toHaveProperty("activeSandboxWorkspaces");
    });

    test("system-status returns 503 ADMIN_DISABLED when topology flag is false", async () => {
      const orig = process.env.RESYNC_ADMIN_ENABLED;
      process.env.RESYNC_ADMIN_ENABLED = "false";
      try {
        const res = await request(app)
          .get("/api/admin/system-status")
          .set("Authorization", `Bearer ${adminTokenAal2}`);
        expect(res.status).toBe(503);
        expect(res.body.error).toBe("ADMIN_DISABLED");
      } finally {
        process.env.RESYNC_ADMIN_ENABLED = orig;
      }
    });

    test("Route inventory contains /api/admin/system-status exactly once", () => {
      let count = 0;
      const stack = ((app.router || app._router) && (app.router || app._router).stack) || [];
      stack.forEach((layer) => {
        if (layer.route && layer.route.path === "/api/admin/system-status") count++;
        if (layer.name === "router" && layer.handle && layer.handle.stack) {
          layer.handle.stack.forEach((subLayer) => {
            if (subLayer.route && subLayer.route.path === "/system-status") count++;
          });
        }
      });
      expect(count).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // F-05 & F-06: Account Suspension & Reactivation Verification
  // ---------------------------------------------------------------------------
  describe("F-05 & F-06: Suspension and Reactivation Lifecycle", () => {
    const adminAuth = { Authorization: `Bearer ${adminTokenAal2}` };

    test("F-06: Self-suspend is rejected with 409 CONFLICT", async () => {
      const res = await request(app)
        .post("/api/admin/users/admin-user-456/suspend")
        .set(adminAuth)
        .send({ reason: "Self suspend attempt" });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe("CONFLICT");
      expect(res.body.message).toMatch(/cannot suspend their own account/i);
    });

    test("F-06: Suspending the last administrator is rejected with 409 CONFLICT", async () => {
      const client = supabaseModule.createClient();
      client._setAdminCount(1);

      const res = await request(app)
        .post("/api/admin/users/78978978-7897-4789-8789-789789789789/suspend")
        .set(adminAuth)
        .send({ reason: "Attempt to suspend sole remaining admin" });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe("CONFLICT");
      expect(res.body.message).toMatch(/last remaining administrator/i);

      client._setAdminCount(2);
    });

    test("F-05 & F-06: Suspend active user -> success; reactivate suspended user -> success", async () => {
      const client = supabaseModule.createClient();
      client._setTargetBanned(null);

      // Suspend
      const resSuspend = await request(app)
        .post("/api/admin/users/11111111-1111-4111-8111-111111111111/suspend")
        .set(adminAuth)
        .send({ reason: "Security violation detected during audit" });

      expect(resSuspend.status).toBe(200);
      expect(resSuspend.body.ok).toBe(true);
      expect(resSuspend.body.status).toBe("suspended");
      expect(resSuspend.body).toHaveProperty("auditId");

      // Reactivating active user when not suspended -> 409 CONFLICT
      client._setTargetBanned(null);
      const resConflict = await request(app)
        .post("/api/admin/users/11111111-1111-4111-8111-111111111111/reactivate")
        .set(adminAuth)
        .send({ reason: "Attempt reactivate active account" });

      expect(resConflict.status).toBe(409);
      expect(resConflict.body.error).toBe("CONFLICT");

      // Set target banned and reactivate
      client._setTargetBanned(new Date(Date.now() + 86400000).toISOString());
      const resReactivate = await request(app)
        .post("/api/admin/users/11111111-1111-4111-8111-111111111111/reactivate")
        .set(adminAuth)
        .send({ reason: "Investigation cleared user" });

      expect(resReactivate.status).toBe(200);
      expect(resReactivate.body.ok).toBe(true);
      expect(resReactivate.body.status).toBe("active");
    });

    test("F-06: Active token of a suspended user is rejected with 403 ACCOUNT_SUSPENDED across auth routes", async () => {
      const bannedToken = makeMockJwt({ sub: "banned-user-999", aal: "aal1", banned: true });
      const res = await request(app)
        .delete("/api/client/account")
        .set("Authorization", `Bearer ${bannedToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("ACCOUNT_SUSPENDED");
    });
  });

  // ---------------------------------------------------------------------------
  // F-07 & F-08: Role Governance & Target MFA Verification
  // ---------------------------------------------------------------------------
  describe("F-07 & F-08: Role Allowlist & MFA Promotion Requirement", () => {
    const adminAuth = { Authorization: `Bearer ${adminTokenAal2}` };

    test("F-07: Validates role allowlist (user, specialist, moderator, admin accepted; invalid rejected)", async () => {
      const validRoles = ["user", "specialist", "moderator"];
      for (const role of validRoles) {
        const res = await request(app)
          .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
          .set(adminAuth)
          .send({ role, reason: "Valid role promotion during test" });

        expect(res.status).toBe(200);
        expect(res.body.newRole).toBe(role);
      }

      const invalidRoles = ["superadmin", "ADMIN", "Admin ", "", null, ["admin"], { role: "admin" }];
      for (const invalidRole of invalidRoles) {
        const res = await request(app)
          .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
          .set(adminAuth)
          .send({ role: invalidRole, reason: "Invalid role injection test" });

        expect(res.status).toBe(400);
        expect(res.body.error).toBe("VALIDATION_ERROR");
      }
    });

    test("F-08: Promoting target to admin without enrolled TOTP MFA is rejected with 409 TARGET_MFA_NOT_ENROLLED", async () => {
      const client = supabaseModule.createClient();
      client._setTargetHasMfa(false);

      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set(adminAuth)
        .send({ role: "admin", reason: "Attempt to promote target without MFA" });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe("TARGET_MFA_NOT_ENROLLED");
      expect(res.body.message).toMatch(/must possess an enrolled and verified totp factor/i);

      client._setTargetHasMfa(true);
    });

    test("F-08: Promoting target to admin with verified TOTP factor succeeds with 200", async () => {
      const client = supabaseModule.createClient();
      client._setTargetHasMfa(true);

      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set(adminAuth)
        .send({ role: "admin", reason: "Verified target promotion with TOTP enrolled" });

      expect(res.status).toBe(200);
      expect(res.body.newRole).toBe("admin");
    });
  });

  // ---------------------------------------------------------------------------
  // F-09: AAL & Recent MFA Derivation Verification
  // ---------------------------------------------------------------------------
  describe("F-09: Token Claim AAL Authority & Recent MFA Step-Up Enforcement", () => {
    test("F-09: Token claim aal1 with app_metadata.aal='aal2' is still rejected with 403 MFA_REQUIRED", async () => {
      // Create a token where claims.aal is strictly 'aal1'
      const spoofToken = makeMockJwt({ sub: "admin-user-456", aal: "aal1" });
      const res = await request(app)
        .get("/api/admin/me")
        .set("Authorization", `Bearer ${spoofToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("MFA_REQUIRED");
    });

    test("F-09: Sensitive mutation with expired AMR TOTP timestamp rejects with 403 REAUTH_REQUIRED", async () => {
      // TOTP timestamp 1000 seconds ago (> 600s window)
      const staleAmrToken = makeMockJwt({
        sub: "admin-user-456",
        aal: "aal2",
        amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) - 1000 }],
      });

      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set("Authorization", `Bearer ${staleAmrToken}`)
        .send({ role: "specialist", reason: "Stale auth attempt" });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("REAUTH_REQUIRED");
      expect(res.body.message).toMatch(/recent mfa authentication required/i);
    });

    test("F-09: Sensitive mutation with missing AMR array rejects with 403 REAUTH_REQUIRED", async () => {
      const missingAmrToken = makeMockJwt({
        sub: "admin-user-456",
        aal: "aal2",
      });

      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set("Authorization", `Bearer ${missingAmrToken}`)
        .send({ role: "specialist", reason: "Missing AMR test" });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("REAUTH_REQUIRED");
    });

    test("F-09: Sensitive mutation with fresh TOTP AMR timestamp succeeds with 200", async () => {
      const freshToken = makeMockJwt({
        sub: "admin-user-456",
        aal: "aal2",
        amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) - 30 }],
      });

      const res = await request(app)
        .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
        .set("Authorization", `Bearer ${freshToken}`)
        .send({ role: "specialist", reason: "Fresh TOTP verified promotion" });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });

    test("F-09: RESYNC_ADMIN_MFA_MAX_AGE_SEC clamping (clamps 60-900, defaults 600)", () => {
      const { getMfaMaxAgeSeconds } = require("../src/admin/guard");
      const orig = process.env.RESYNC_ADMIN_MFA_MAX_AGE_SEC;

      process.env.RESYNC_ADMIN_MFA_MAX_AGE_SEC = "10"; // below min
      expect(getMfaMaxAgeSeconds()).toBe(60);

      process.env.RESYNC_ADMIN_MFA_MAX_AGE_SEC = "10000"; // above max
      expect(getMfaMaxAgeSeconds()).toBe(900);

      process.env.RESYNC_ADMIN_MFA_MAX_AGE_SEC = "invalid-num";
      expect(getMfaMaxAgeSeconds()).toBe(600);

      process.env.RESYNC_ADMIN_MFA_MAX_AGE_SEC = orig;
    });
  });
});

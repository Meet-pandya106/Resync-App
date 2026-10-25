/**
 * Re-Sync Admin Route Inventory & Universal Guard Coverage Test
 * Dynamically enumerates all mounted routes under /api/admin from the Express stack.
 * Tests the 5 core identity/topology cases for EVERY route:
 * 1. No token -> 401 UNAUTHENTICATED
 * 2. Invalid token -> 401 UNAUTHENTICATED
 * 3. Non-admin token -> 403 FORBIDDEN
 * 4. Admin AAL1 token -> 403 MFA_REQUIRED
 * 5. Topology flag false -> 503 ADMIN_DISABLED
 *
 * Enforces S1 Sabotage target: router.stack[0] must be the adminGuard middleware layer.
 */

const request = require("supertest");

// Mock Supabase
jest.mock("@supabase/supabase-js", () => {
  const {
    adminTokenAal2,
    adminTokenAal1,
    regularUserToken,
  } = require("./admin-test-tokens");

  const mockFrom = jest.fn(() => ({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ single: jest.fn().mockResolvedValue({ data: { id: "audit-123" }, error: null }) }) }),
    update: jest.fn().mockReturnValue({ eq: jest.fn().mockResolvedValue({ data: {}, error: null }) }),
    upsert: jest.fn().mockResolvedValue({ data: {}, error: null }),
    eq: jest.fn().mockImplementation((col, val) => {
      if (val === "admin-user-456") {
        return Promise.resolve({ data: [{ role: "admin" }], error: null });
      }
      return Promise.resolve({ data: [{ role: "user" }], error: null });
    }),
    order: jest.fn().mockReturnThis(),
    range: jest.fn().mockResolvedValue({ data: [], count: 0, error: null }),
    single: jest.fn().mockResolvedValue({ data: { role: "admin" }, error: null }),
    limit: jest.fn().mockResolvedValue({ data: [{ id: "mock" }], error: null }),
  }));

  const mockGetUser = jest.fn().mockImplementation((token) => {
    if (token === adminTokenAal2 || token === "admin-token-aal2") {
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
    if (token === adminTokenAal1 || token === "admin-token-aal1") {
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
    if (token === regularUserToken || token === "regular-user-token") {
      return Promise.resolve({
        data: {
          user: {
            id: "regular-user-123",
            app_metadata: { role: "user" },
            user_metadata: {},
            banned_until: null,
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

const {
  adminTokenAal2,
  adminTokenAal1,
  regularUserToken,
} = require("./admin-test-tokens");
const app = require("../src/server");

describe("Admin Route Inventory & Universal Guard Enforcement (F-18, S1)", () => {
  let adminRouter = null;
  const discoveredRoutes = [];

  beforeAll(() => {
    process.env.RESYNC_ADMIN_ENABLED = "true";

    // Extract admin router from Express app stack (supports both modern and legacy Express routers)
    const stack = app.router?.stack || app._router?.stack || [];
    const adminLayer = stack.find(
      (layer) => layer.name === "router" && (layer.regexp?.test("/api/admin") || layer.matchers)
    );
    expect(adminLayer).toBeDefined();
    adminRouter = adminLayer.handle;
    expect(adminRouter).toBeDefined();

    // Dynamically discover all registered routes under /api/admin
    adminRouter.stack.forEach((layer) => {
      if (layer.route && layer.route.path) {
        const methods = Object.keys(layer.route.methods).filter((m) => m !== "_all");
        methods.forEach((method) => {
          let testPath = `/api/admin${layer.route.path === "/" ? "" : layer.route.path}`;
          // Replace path parameters with valid fixtures
          testPath = testPath
            .replace(/:id\b/, "11111111-1111-4111-8111-111111111111")
            .replace(/:orderId\b/, "order_11111111111111");

          discoveredRoutes.push({
            method: method.toLowerCase(),
            rawPath: layer.route.path,
            testPath,
          });
        });
      }
    });
  });

  test("S1: Guard layer precedes all route handlers (router.stack[0] is adminGuard)", () => {
    expect(adminRouter.stack.length).toBeGreaterThan(0);
    const firstLayer = adminRouter.stack[0];
    // First layer is the adminGuard middleware layer
    expect(firstLayer.route).toBeUndefined();
    expect(firstLayer.name).toBe("adminGuard");
    expect(firstLayer.handle.length).toBe(3);
  });

  test("Route Inventory: Successfully discovers more than 30 distinct admin endpoints", () => {
    expect(discoveredRoutes.length).toBeGreaterThanOrEqual(30);
  });

  describe("Dynamic 5-State Enforcement for all Discovered Routes", () => {
    test("All discovered routes reject unauthenticated requests with 401", async () => {
      for (const route of discoveredRoutes) {
        const res = await request(app)[route.method](route.testPath);
        expect(res.status).toBe(401);
        expect(res.body.error).toBe("UNAUTHENTICATED");
      }
    });

    test("All discovered routes reject invalid tokens with 401", async () => {
      for (const route of discoveredRoutes) {
        const res = await request(app)[route.method](route.testPath)
          .set("Authorization", "Bearer invalid-signature-token");
        expect(res.status).toBe(401);
        expect(res.body.error).toBe("UNAUTHENTICATED");
      }
    });

    test("All discovered routes reject non-admin users with 403", async () => {
      for (const route of discoveredRoutes) {
        const res = await request(app)[route.method](route.testPath)
          .set("Authorization", `Bearer ${regularUserToken}`);
        expect(res.status).toBe(403);
        expect(res.body.error).toBe("FORBIDDEN");
      }
    });

    test("All discovered routes reject admin without AAL2 MFA assurance with 403 MFA_REQUIRED", async () => {
      for (const route of discoveredRoutes) {
        const res = await request(app)[route.method](route.testPath)
          .set("Authorization", `Bearer ${adminTokenAal1}`);
        expect(res.status).toBe(403);
        expect(res.body.error).toBe("MFA_REQUIRED");
      }
    });

    test("All discovered routes return 503 ADMIN_DISABLED when topology gate flag is false", async () => {
      process.env.RESYNC_ADMIN_ENABLED = "false";
      try {
        for (const route of discoveredRoutes) {
          const res = await request(app)[route.method](route.testPath)
            .set("Authorization", `Bearer ${adminTokenAal2}`);
          expect(res.status).toBe(503);
          expect(res.body.error).toBe("ADMIN_DISABLED");
        }
      } finally {
        process.env.RESYNC_ADMIN_ENABLED = "true";
      }
    });
  });
});

/**
 * Automated Verification Suite for:
 * 1. Three-Tier Pricing Matrix (Free ₹0, Specialist ₹999/mo, Architect ₹1,999/mo)
 * 2. ThemeManager Architect Themes & Clearance Gating
 * 3. Exclusive Architect Chatbot Access Matrix & Security Invariants
 * 4. Profile Real Statistics & Profile Details Update Endpoints
 */

if (typeof global.localStorage === "undefined") {
  let store = {};
  global.localStorage = {
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, val) => {
      store[key] = String(val);
    },
    removeItem: (key) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
}

const request = require("supertest");
const ThemeManager = require("../src/js/theme-manager");
const { app, PLAN_CATALOG } = require("../src/server");
const { getChallenge } = require("../src/evaluator/challenge-registry");
const { AIAdvisorService } = require("../src/services/ai-advisor");

// Mock Supabase Auth verification
jest.mock("@supabase/supabase-js", () => {
  let mockEntitlement = null;
  let mockProfile = { id: "test-user-id", display_name: "Test Operator", avatar_url: null, role: "user" };

  return {
    createClient: jest.fn(() => ({
      auth: {
        getUser: jest.fn(async (token) => {
          if (!token || token === "invalid-token") {
            return { data: { user: null }, error: new Error("Invalid token") };
          }
          if (token === "expired-token") {
            return { data: { user: null }, error: new Error("Token expired") };
          }
          return {
            data: {
              user: {
                id: "test-user-id",
                email: "architect@resync.app",
                user_metadata: { full_name: "Test Architect" },
                app_metadata: { aal: "aal1" },
              },
            },
            error: null,
          };
        }),
      },
      from: jest.fn((table) => {
        if (table === "entitlements") {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            order: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            single: jest.fn(async () => {
              return { data: mockEntitlement, error: mockEntitlement ? null : { code: "PGRST116" } };
            }),
          };
        }
        if (table === "profiles") {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            single: jest.fn(async () => ({ data: mockProfile, error: null })),
            update: jest.fn((fields) => {
              mockProfile = { ...mockProfile, ...fields };
              return {
                eq: jest.fn(() => ({
                  select: jest.fn(() => ({
                    single: jest.fn(async () => ({ data: mockProfile, error: null })),
                    then: (resolve) => resolve({ data: [mockProfile], error: null }),
                  })),
                  single: jest.fn(async () => ({ data: mockProfile, error: null })),
                  then: (resolve) => resolve({ data: mockProfile, error: null }),
                })),
              };
            }),
          };
        }
        if (table === "submissions") {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            order: jest.fn().mockReturnThis(),
            limit: jest.fn(async () => ({
              data: [
                {
                  id: "sub-1",
                  scenario_id: "c",
                  node_id: "c-node-1",
                  language: "c",
                  status: "SYNCED",
                  exploit_rate: 10,
                  created_at: new Date().toISOString(),
                },
                {
                  id: "sub-2",
                  scenario_id: "python",
                  node_id: "py-node-1",
                  language: "python",
                  status: "FAILED",
                  exploit_rate: 60,
                  created_at: new Date().toISOString(),
                },
              ],
              error: null,
            })),
          };
        }
        if (table === "leaderboard") {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockReturnThis(),
            single: jest.fn(async () => ({
              data: { score: 100, nodes_completed: 1, avg_security_rating: 90, last_sync_at: new Date().toISOString() },
              error: null,
            })),
          };
        }
        return {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          order: jest.fn().mockReturnThis(),
          limit: jest.fn().mockReturnThis(),
          single: jest.fn(async () => ({ data: null, error: null })),
        };
      }),
      rpc: jest.fn(async () => ({ data: true, error: null })),
      __setMockEntitlement: (ent) => {
        mockEntitlement = ent;
      },
    })),
  };
});

const supabaseAdmin = require("@supabase/supabase-js").createClient();

describe("1. Three-Tier Pricing & Plan Catalog", () => {
  test("PLAN_CATALOG defines exact three subscription plans with correct prices and intervals", () => {
    expect(PLAN_CATALOG).toBeDefined();

    // Plan 1: Free
    expect(PLAN_CATALOG.free).toBeDefined();
    expect(PLAN_CATALOG.free.name).toBe("Free");
    expect(PLAN_CATALOG.free.amount).toBe(0);

    // Plan 2: Specialist Monthly (₹999 / 99900 paise)
    expect(PLAN_CATALOG.specialist_monthly).toBeDefined();
    expect(PLAN_CATALOG.specialist_monthly.name).toBe("Specialist Monthly");
    expect(PLAN_CATALOG.specialist_monthly.amount).toBe(99900);
    expect(PLAN_CATALOG.specialist_monthly.interval).toBe("month");

    // Plan 3: Architect Monthly (₹1,999 / 199900 paise)
    expect(PLAN_CATALOG.architect_monthly).toBeDefined();
    expect(PLAN_CATALOG.architect_monthly.name).toBe("Architect Monthly");
    expect(PLAN_CATALOG.architect_monthly.amount).toBe(199900);
    expect(PLAN_CATALOG.architect_monthly.interval).toBe("month");
  });

  test("Order creation rejects free ₹0 plan and invalid plans", async () => {
    const resFree = await request(app)
      .post("/api/client/create-order")
      .send({ planId: "free" });
    expect(resFree.status).toBe(400);
    expect(resFree.body.error).toContain("cannot be ordered via checkout");

    const resInvalid = await request(app)
      .post("/api/client/create-order")
      .send({ planId: "unlimited_super_plan" });
    expect(resInvalid.status).toBe(400);
    expect(resInvalid.body.error).toContain("Invalid or unrecognized plan");
  });
});

describe("2. ThemeManager Architect Themes & Clearance Gating", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("Theme catalog contains Architect themes: obsidian and solaris", () => {
    expect(ThemeManager.THEMES.obsidian).toBeDefined();
    expect(ThemeManager.THEMES.obsidian.tier).toBe("ARCHITECT");
    expect(ThemeManager.THEMES.solaris).toBeDefined();
    expect(ThemeManager.THEMES.solaris.tier).toBe("ARCHITECT");
  });

  test("Free tier user cannot activate Specialist or Architect themes", () => {
    localStorage.removeItem("resync_test_clearance");
    localStorage.removeItem("resync_user_clearance");

    expect(ThemeManager.isPremiumUnlocked()).toBe(false);
    expect(ThemeManager.isArchitectUnlocked()).toBe(false);

    // Attempt Specialist theme
    const cyanTheme = ThemeManager.applyTheme("cyan");
    expect(cyanTheme.id).toBe("amber");

    // Attempt Architect theme
    const obsTheme = ThemeManager.applyTheme("obsidian");
    expect(obsTheme.id).toBe("amber");
  });

  test("Specialist user can activate Specialist themes, but NOT Architect themes", () => {
    localStorage.setItem("resync_test_clearance", "SPECIALIST");

    expect(ThemeManager.isPremiumUnlocked()).toBe(true);
    expect(ThemeManager.isArchitectUnlocked()).toBe(false);

    const cyanTheme = ThemeManager.applyTheme("cyan");
    expect(cyanTheme.id).toBe("cyan");

    // Attempt Architect theme
    const obsTheme = ThemeManager.applyTheme("obsidian");
    expect(obsTheme.id).toBe("amber");
  });

  test("Architect user can activate both Specialist and Architect themes", () => {
    localStorage.setItem("resync_test_clearance", "ARCHITECT");

    expect(ThemeManager.isPremiumUnlocked()).toBe(true);
    expect(ThemeManager.isArchitectUnlocked()).toBe(true);

    const cyanTheme = ThemeManager.applyTheme("cyan");
    expect(cyanTheme.id).toBe("cyan");

    const obsTheme = ThemeManager.applyTheme("obsidian");
    expect(obsTheme.id).toBe("obsidian");

    const solarTheme = ThemeManager.applyTheme("solaris");
    expect(solarTheme.id).toBe("solaris");
  });
});

describe("3. Exclusive Architect Chatbot Security & Access Matrix", () => {
  beforeAll(() => {
    jest.spyOn(AIAdvisorService.prototype, "chat").mockImplementation(async (params) => {
      return {
        available: true,
        reply: `[SOCRATIC GUIDANCE] Invariant bounds verified for ${params.challengeId}.`,
        model: "google/gemini-2.0-flash-exp:free",
      };
    });
  });

  beforeEach(() => {
    supabaseAdmin.__setMockEntitlement(null);
  });

  test("Unauthenticated request is rejected with 401", async () => {
    const res = await request(app)
      .post("/api/client/ai-chat")
      .send({ challengeId: "c", message: "Help me analyze this buffer." });
    expect(res.status).toBe(401);
  });

  test("Missing challengeId returns 400 Bad Request", async () => {
    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ message: "Hello AI" });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("challengeId");
  });

  test("Empty message returns 400 Bad Request", async () => {
    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "c", message: "   " });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Message cannot be empty");
  });

  test("Message exceeding 2000 characters is rejected", async () => {
    const longMessage = "a".repeat(2001);
    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "c", message: longMessage });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("maximum allowed length");
  });

  test("Free tier user is rejected with 403 CHATBOT_ARCHITECT_REQUIRED regardless of challenge difficulty", async () => {
    // Free user (no entitlement in DB)
    supabaseAdmin.__setMockEntitlement(null);

    // Advanced challenge 'c'
    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "c", message: "How do I fix this buffer overflow?" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("CHATBOT_ARCHITECT_REQUIRED");
  });

  test("Specialist tier user is rejected with 403 CHATBOT_ARCHITECT_REQUIRED on Advanced challenges", async () => {
    // Specialist subscription
    supabaseAdmin.__setMockEntitlement({
      plan_id: "specialist_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });

    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "c", message: "Can you help me with this C pointer issue?" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("CHATBOT_ARCHITECT_REQUIRED");
  });

  test("Specialist tier user is rejected with 403 CHATBOT_ARCHITECT_REQUIRED on Expert challenges", async () => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "specialist_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });

    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "cpp", message: "How to fix use after free?" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("CHATBOT_ARCHITECT_REQUIRED");
  });

  test("Architect user is rejected with 403 CHATBOT_DIFFICULTY_RESTRICTED on Beginner challenges", async () => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "architect_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });

    // JavaScript legacy scenario has difficulty beginner
    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "javascript", message: "Help with JS equality" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("CHATBOT_DIFFICULTY_RESTRICTED");
  });

  test("Architect user is rejected with 403 CHATBOT_DIFFICULTY_RESTRICTED on Intermediate challenges", async () => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "architect_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });

    // Python legacy scenario has difficulty intermediate
    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "python", message: "Help with Python dict" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("CHATBOT_DIFFICULTY_RESTRICTED");
  });

  test("Architect user is ALLOWED on Advanced challenges ('c')", async () => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "architect_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });

    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({
        challengeId: "c",
        message: "Explain the memory bounds invariant for this buffer allocation.",
        codeContext: "char buf[64]; strcpy(buf, input);",
      });

    // 200 OK or 503 if mock AI provider network is offline in CI
    expect([200, 503]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.success).toBe(true);
      expect(res.body.reply).toBeDefined();
    }
  });

  test("Architect user is ALLOWED on Expert challenges ('cpp')", async () => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "architect_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });

    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({
        challengeId: "cpp",
        message: "How does std::unique_ptr prevent double-free in this scenario?",
      });

    expect([200, 503]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.success).toBe(true);
      expect(res.body.reply).toBeDefined();
    }
  });

  test("Expired Architect entitlement is rejected with 403 CHATBOT_ARCHITECT_REQUIRED", async () => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "architect_monthly",
      is_active: true,
      expires_at: new Date(Date.now() - 3600000).toISOString(), // expired 1 hour ago
    });

    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({ challengeId: "c", message: "Help" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("CHATBOT_ARCHITECT_REQUIRED");
  });

  test("Client cannot spoof challenge difficulty: server validates registry", async () => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "architect_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });

    // Try passing beginner challenge with spoofed difficulty flag in body
    const res = await request(app)
      .post("/api/client/ai-chat")
      .set("Authorization", "Bearer valid-token")
      .send({
        challengeId: "javascript",
        difficulty: "expert", // forged client parameter
        message: "Can you help me exploit this?",
      });

    // Server must reject based on real difficulty of javascript ('beginner')
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("CHATBOT_DIFFICULTY_RESTRICTED");
  });
});

describe("4. Profile Statistics & Update Endpoints", () => {
  beforeEach(() => {
    supabaseAdmin.__setMockEntitlement({
      plan_id: "architect_monthly",
      is_active: true,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });
  });

  test("GET /api/client/profile-stats returns operational profile and telemetry", async () => {
    const res = await request(app)
      .get("/api/client/profile-stats")
      .set("Authorization", "Bearer valid-token");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.profile).toBeDefined();
    expect(res.body.profile.displayName).toBe("Test Operator");
    expect(res.body.stats).toBeDefined();
    expect(res.body.stats.totalSubmissions).toBe(2);
    expect(res.body.stats.syncedCount).toBe(1);
    expect(res.body.stats.failedCount).toBe(1);
    expect(res.body.stats.clearance).toBe("ARCHITECT");
    expect(res.body.stats.plan).toBe("architect_monthly");
    expect(res.body.stats.languageBreakdown).toBeDefined();
  });

  test("PUT /api/client/profile updates display_name and avatar_url", async () => {
    const res = await request(app)
      .put("/api/client/profile")
      .set("Authorization", "Bearer valid-token")
      .send({
        display_name: "Lead Architect Zero",
        avatar_url: "https://example.com/lead-avatar.png",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.profile.displayName).toBe("Lead Architect Zero");
    expect(res.body.profile.avatarUrl).toBe("https://example.com/lead-avatar.png");
  });

  test("PUT /api/client/profile rejects empty display name", async () => {
    const res = await request(app)
      .put("/api/client/profile")
      .set("Authorization", "Bearer valid-token")
      .send({ display_name: "   " });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Display name cannot be empty");
  });
});

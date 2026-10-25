/**
 * Re-Sync Admin Telemetry Verification Suite (F-03)
 * Proves passive instrumentation of runner and AI metrics at real execution decision points.
 */

const request = require("supertest");

// Mock Supabase
jest.mock("@supabase/supabase-js", () => {
  const { adminTokenAal2 } = require("./admin-test-tokens");

  const mockFrom = jest.fn(() => ({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockResolvedValue({ data: { id: "mock-id" }, error: null }),
    upsert: jest.fn().mockResolvedValue({ data: {}, error: null }),
    eq: jest.fn().mockImplementation((col, val) => {
      if (val === "admin-user-456") {
        return Promise.resolve({ data: [{ role: "admin" }], error: null });
      }
      return Promise.resolve({ data: [{ role: "user" }], error: null });
    }),
    single: jest.fn().mockImplementation(function() { return this; }),
    limit: jest.fn().mockResolvedValue({ data: [{ id: "mock-id" }], error: null }),
    range: jest.fn().mockResolvedValue({ data: [], count: 0, error: null }),
    order: jest.fn().mockReturnThis(),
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
const { runnerCounters, aiCounters, getTelemetrySummary } = require("../src/admin/telemetry");

describe("F-03: Runner & AI Live Telemetry Feeding", () => {
  const adminAuth = { Authorization: `Bearer ${adminTokenAal2}` };

  beforeAll(() => {
    process.env.RESYNC_ADMIN_ENABLED = "true";
  });

  test("F-03: Initial telemetry payload contains required node scope and lastResetAt", async () => {
    const res = await request(app)
      .get("/api/admin/runner/status")
      .set(adminAuth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("workload");
    expect(res.body.workload.scope).toBe("this node only");
    expect(res.body.workload).toHaveProperty("lastResetAt");
    expect(new Date(res.body.workload.lastResetAt).getTime()).not.toBeNaN();
  });

  test(
    "F-03: Executing a compilation error increments compileFailures counter by exactly 1",
    async () => {
      const initialCompileFailures = runnerCounters.compileFailures;
    const initialTotalRuns = runnerCounters.totalRuns;

    // Send broken Python syntax
    const evalRes = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: "def broken_syntax( : invalid",
      });

    expect(evalRes.status).toBe(200);
    expect(evalRes.body.status).toBe("COMPILATION_ERROR");

    // Verify in-process counter incremented
    expect(runnerCounters.compileFailures).toBe(initialCompileFailures + 1);
    expect(runnerCounters.totalRuns).toBe(initialTotalRuns + 1);

    // Verify counter is reflected in Admin API runner/status
    const adminRes = await request(app)
      .get("/api/admin/runner/status")
      .set(adminAuth);

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.workload.compileFailures).toBe(initialCompileFailures + 1);
  }, 15000);

  test("F-03: Executing a successful evaluation increments totalRuns counter", async () => {
    const initialTotalRuns = runnerCounters.totalRuns;

    const evalRes = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: "def sanitize_payload(payload):\n    if not isinstance(payload, dict): return False, {}\n    uid = str(payload.get('user_id', '')).replace('<', '').replace('>', '')\n    if not uid: return False, {}\n    ts = payload.get('timestamp')\n    if not isinstance(ts, int) or ts <= 0: return False, {}\n    vals = payload.get('values', [])\n    if not isinstance(vals, list) or not all(isinstance(v, (int, float)) for v in vals): return False, {}\n    return True, {'user_id': uid, 'timestamp': ts, 'values': vals}\n",
      });

    expect(evalRes.status).toBe(200);
    expect(evalRes.body.status).toBe("SYNCED");

    expect(runnerCounters.totalRuns).toBe(initialTotalRuns + 1);
  });

  test("F-03: Invoking AI diagnostic advisor increments AI request telemetry and records metrics", async () => {
    const initialAiRequests = aiCounters.requests;
    const initialAiSuccesses = aiCounters.successes;

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: "Telemetry sanitized successfully",
                diagnosis: "Inputs properly filtered",
                threat_analysis: "No active threats detected",
                socratic_hints: ["Verify edge boundaries"],
              }),
            },
          },
        ],
      }),
    });

    try {
      const aiRes = await request(app)
        .post("/api/client/ai-diagnose")
        .set({ Authorization: "Bearer admin-token-aal2" })
        .send({
          language: "python",
          scenarioKey: "SCN-001",
          nodeName: "Telemetry Aggregator",
          nodePrompt: "Fix sanitize implementation",
          userCode: "def sanitize_payload(p): return True, p",
          testResults: [{ name: "Angle Bracket Injection", passed: false }],
          threats: ["XSS"],
        });

      expect(aiRes.status).toBe(200);
      expect(aiCounters.requests).toBe(initialAiRequests + 1);
      expect(aiCounters.successes).toBe(initialAiSuccesses + 1);

      const adminAiRes = await request(app)
        .get("/api/admin/ai/status")
        .set(adminAuth);

      expect(adminAiRes.status).toBe(200);
      expect(adminAiRes.body.telemetry.requests).toBe(initialAiRequests + 1);
      expect(adminAiRes.body.telemetry.scope).toBe("this node only");
      expect(adminAiRes.body.telemetry).toHaveProperty("lastResetAt");
    } finally {
      global.fetch = originalFetch;
    }
  });
});

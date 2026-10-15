/**
 * Integration Test for Submissions Evaluation API
 * Tests POST /api/client/submissions/evaluate and POST /api/v1/submissions
 */

const request = require("supertest");
const app = require("../src/server");

describe("Submissions Evaluation API Endpoints", () => {
  test("POST /api/client/submissions/evaluate rejects request with missing challengeId or sourceCode", async () => {
    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/missing required challengeId or sourceCode/i);
  });

  test("POST /api/client/submissions/evaluate evaluates valid Python solution and returns SYNCED", async () => {
    const validCode = `
def sanitize_payload(payload):
    if not isinstance(payload, dict):
        return False, {}
    user_id = str(payload.get("user_id", "")).replace("<", "").replace(">", "")
    ts = payload.get("timestamp")
    if not isinstance(ts, int) or ts <= 0:
        return False, {}
    values = payload.get("values")
    if not isinstance(values, list):
        return False, {}
    return True, {"user_id": user_id, "timestamp": ts, "values": values}
`;
    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: validCode,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("SYNCED");
    expect(res.body.exploitRate).toBe(0);
    expect(res.body.visibleResults.length).toBeGreaterThan(0);
  });

  test("POST /api/v1/submissions (alias) functions identically", async () => {
    const res = await request(app)
      .post("/api/v1/submissions")
      .send({
        challengeId: "js-sanitizer",
        languageId: "javascript",
        sourceCode: `
function sanitizePayload(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return [false, {}];
  const uid = String(p.user_id || '').replace(/[<>]/g, '');
  if (typeof p.timestamp !== 'number' || p.timestamp <= 0 || !Number.isInteger(p.timestamp)) return [false, {}];
  if (!Array.isArray(p.values)) return [false, {}];
  return [true, { user_id: uid, timestamp: p.timestamp, values: p.values }];
}
`,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("SYNCED");
    expect(res.body.exploitRate).toBe(0);
  });

  test("Rejects oversized submission payload (>64KB)", async () => {
    const hugeCode = "x = 1\n".repeat(15000); // ~90KB
    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: hugeCode,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/exceeds 64KB/i);
  });
});

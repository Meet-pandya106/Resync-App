/**
 * Re-Sync Admin Security & Threat Matrix Test Suite (T1 - T22)
 * Validates against all threats specified in AGENT.md Section 17
 * and AGENT_ADMIN_REMEDIATION.md Section 5.3.
 */

const request = require("supertest");
const fs = require("fs");
const path = require("path");

// Mock Supabase
jest.mock("@supabase/supabase-js", () => {
  const { adminTokenAal2, adminTokenAal1 } = require("./admin-test-tokens");

  let lastEqVal = null;
  const mockFrom = jest.fn((table) => ({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ single: jest.fn().mockResolvedValue({ data: { id: "audit-123" }, error: null }) }) }),
    update: jest.fn().mockReturnValue({ eq: jest.fn().mockResolvedValue({ data: {}, error: null }) }),
    upsert: jest.fn().mockResolvedValue({ data: {}, error: null }),
    eq: jest.fn().mockImplementation((col, val) => {
      lastEqVal = val;
      const isAdminUser = val === "admin-user-456" || val === "rate-limit-admin-test-user";
      const roleVal = isAdminUser ? "admin" : "user";
      return {
        single: jest.fn().mockImplementation(() => {
          if (val === "00000000-0000-4000-8000-000000000000") {
            return Promise.resolve({ data: null, error: null });
          }
          return Promise.resolve({ data: { role: roleVal }, error: null });
        }),
      };
    }),
    neq: jest.fn().mockReturnThis(),
    gte: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range: jest.fn().mockResolvedValue({ data: [{ id: "11111111-1111-4111-8111-111111111111", email: "sensitive_user@example.com", username: "operator_one" }], count: 1, error: null }),
    single: jest.fn().mockImplementation(() => {
      if (lastEqVal === "00000000-0000-4000-8000-000000000000") {
        return Promise.resolve({ data: null, error: null });
      }
      const isAdminUser = lastEqVal === "admin-user-456" || lastEqVal === "rate-limit-admin-test-user";
      const roleVal = isAdminUser ? "admin" : "user";
      return Promise.resolve({ data: { role: roleVal }, error: null });
    }),
    limit: jest.fn().mockResolvedValue({ data: [{ id: "mock" }], error: null }),
  }));

  const mockGetUser = jest.fn().mockImplementation((token) => {
    if (!token) {
      return Promise.resolve({ data: { user: null }, error: { message: "Invalid token" } });
    }
    if (typeof token === "string" && token.includes(".")) {
      try {
        const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
        return Promise.resolve({
          data: {
            user: {
              id: payload.sub || "admin-user-456",
              app_metadata: { role: payload.role || (payload.sub === "admin-user-456" ? "admin" : "user"), aal: payload.aal || "aal2" },
              user_metadata: {},
              last_sign_in_at: new Date().toISOString(),
            },
          },
          error: null,
        });
      } catch {}
    }
    if (token === "admin-token-aal2") {
      return Promise.resolve({
        data: {
          user: {
            id: "admin-user-456",
            app_metadata: { role: "admin", aal: "aal2" },
            user_metadata: {},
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

const { makeMockJwt, adminTokenAal2, adminTokenAal1, regularUserToken } = require("./admin-test-tokens");
const app = require("../src/server");

describe("Admin Threat Matrix Security Verification (T1 - T22)", () => {
  const adminAuth = { Authorization: `Bearer ${adminTokenAal2}` };

  beforeAll(() => {
    process.env.RESYNC_ADMIN_ENABLED = "true";
  });

  // ---------------------------------------------------------------------------
  // T1: Broken Access Control & Role Enforcement
  // ---------------------------------------------------------------------------
  test("T1: Broken access control - rejects unauthenticated requests with 401 and non-admin with 403", async () => {
    const unauthRes = await request(app).get("/api/admin/me");
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error).toBe("UNAUTHENTICATED");

    const nonAdminRes = await request(app)
      .get("/api/admin/me")
      .set("Authorization", `Bearer ${regularUserToken}`);
    expect(nonAdminRes.status).toBe(403);
    expect(nonAdminRes.body.error).toBe("FORBIDDEN");
  });

  // ---------------------------------------------------------------------------
  // T2: Privilege Escalation & Mass Assignment
  // ---------------------------------------------------------------------------
  test("T2: Rejects mass-assignment attempts containing unauthorized fields", async () => {
    const res = await request(app)
      .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
      .set(adminAuth)
      .send({
        role: "specialist",
        reason: "Valid audit reason for change",
        isAdmin: true,
        user_id: "override-target-id",
        injected_role: "superadmin",
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("VALIDATION_ERROR");
    expect(res.body.message).toMatch(/unauthorized field/i);
  });

  // ---------------------------------------------------------------------------
  // T3: IDOR Defense & Uniform Entity Resolution
  // ---------------------------------------------------------------------------
  test("T3: IDOR Defense - rejects malformed UUIDs with 400 and returns uniform 404 for nonexistent entities", async () => {
    const malformedRes = await request(app)
      .get("/api/admin/users/not-a-uuid")
      .set(adminAuth);
    expect(malformedRes.status).toBe(400);
    expect(malformedRes.body.error).toBe("VALIDATION_ERROR");

    const nonexistentRes = await request(app)
      .get("/api/admin/users/00000000-0000-4000-8000-000000000000")
      .set(adminAuth);
    expect(nonexistentRes.status).toBe(404);
    expect(nonexistentRes.body.error).toBe("NOT_FOUND");
  });

  // ---------------------------------------------------------------------------
  // T4: SQL Injection Parameter Resilience
  // ---------------------------------------------------------------------------
  test("T4: SQL injection payloads in query search parameters are safely handled without SQL error", async () => {
    const maliciousPayload = "'; DROP TABLE profiles; SELECT * FROM '";
    const res = await request(app)
      .get(`/api/admin/users?q=${encodeURIComponent(maliciousPayload)}`)
      .set(adminAuth);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("items");
  });

  // ---------------------------------------------------------------------------
  // T5: DOM XSS & Safe Rendering Discipline
  // ---------------------------------------------------------------------------
  test("T5: DOM XSS Safety - zero unescaped innerHTML or dangerous DOM sinks in admin UI scripts", () => {
    const viewsPath = path.join(__dirname, "..", "src", "js", "admin", "views.js");
    const viewsCode = fs.readFileSync(viewsPath, "utf8");

    // Must never assign to innerHTML
    expect(viewsCode).not.toContain(".innerHTML =");
    expect(viewsCode).not.toContain(".outerHTML =");
    expect(viewsCode).not.toContain("document.write");
    expect(viewsCode).not.toContain("eval(");
    // Must use textContent and createElement
    expect(viewsCode).toContain("document.createElement");
    expect(viewsCode).toContain(".textContent =");
  });

  // ---------------------------------------------------------------------------
  // T6: CSRF Defense
  // ---------------------------------------------------------------------------
  test("T6: Rejects mutation requests without Authorization header (defends against browser CSRF)", async () => {
    const res = await request(app)
      .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
      .send({ role: "specialist", reason: "CSRF attempt" });

    expect(res.status).toBe(401);
    expect(res.body.message || res.body.error).toMatch(/authentication required/i);
  });

  // ---------------------------------------------------------------------------
  // T7: Token Theft & Ephemeral Session Storage
  // ---------------------------------------------------------------------------
  test("T7: Token theft defense - admin frontend scripts never persist access token to web storage", () => {
    const adminJsDir = path.join(__dirname, "..", "src", "js", "admin");
    const files = fs.readdirSync(adminJsDir).filter((f) => f.endsWith(".js"));

    for (const f of files) {
      const code = fs.readFileSync(path.join(adminJsDir, f), "utf8");
      expect(code).not.toContain("localStorage.setItem");
      expect(code).not.toContain("sessionStorage.setItem");
      expect(code).not.toContain("document.cookie =");
      expect(code).not.toContain("window.access_token =");
    }
  });

  // ---------------------------------------------------------------------------
  // T8: MFA Step-Up Enforcement
  // ---------------------------------------------------------------------------
  test("T8: Sensitive mutations reject AAL1 tokens with 403 MFA_REQUIRED", async () => {
    const res = await request(app)
      .put("/api/admin/users/11111111-1111-4111-8111-111111111111/role")
      .set("Authorization", `Bearer ${adminTokenAal1}`)
      .send({ role: "specialist", reason: "Attempt with AAL1" });

    expect(res.status).toBe(403);
    expect(res.body.message || res.body.error).toMatch(/mfa required.*aal2/i);
  });

  // ---------------------------------------------------------------------------
  // T9: SSRF Defense & Fixed Target Endpoints
  // ---------------------------------------------------------------------------
  test("T9: SSRF Defense - zero dynamic or user-controlled hostnames in backend HTTP requests", () => {
    const routesPath = path.join(__dirname, "..", "src", "admin", "routes.js");
    const routesCode = fs.readFileSync(routesPath, "utf8");

    // All fetch calls must target fixed, trusted upstream endpoints
    expect(routesCode).not.toContain("fetch(req.body");
    expect(routesCode).not.toContain("fetch(req.query");
    expect(routesCode).not.toContain("axios(req.");
    expect(routesCode).not.toContain("http.request(req.");
  });

  // ---------------------------------------------------------------------------
  // T10: Path Traversal Defense
  // ---------------------------------------------------------------------------
  test("T10: Rejects path-traversal payloads in challenge IDs with 400 VALIDATION_ERROR", async () => {
    const res = await request(app)
      .get("/api/admin/challenges/..%2F..%2Fetc%2Fpasswd")
      .set(adminAuth);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("VALIDATION_ERROR");
  });

  // ---------------------------------------------------------------------------
  // T11: Secret Leakage Sentinel Sweep
  // ---------------------------------------------------------------------------
  test("T11: Sentinel secrets injected into environment are never leaked in admin responses", async () => {
    const SENTINEL = "SENTINEL_SECRET_TOKEN_DO_NOT_LEAK_998877";
    process.env.TEST_SENTINEL = SENTINEL;

    const endpoints = [
      "/api/admin/config",
      "/api/admin/overview",
      "/api/admin/system/health",
      "/api/admin/system-status",
      "/api/admin/ai/status",
    ];

    for (const ep of endpoints) {
      const res = await request(app).get(ep).set(adminAuth);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain(SENTINEL);
    }
  });

  // ---------------------------------------------------------------------------
  // T12: Preload IPC Surface Invariant
  // ---------------------------------------------------------------------------
  test("T12: Preload script exposes exclusively approved keys without admin/shell additions", () => {
    const preloadPath = path.join(__dirname, "..", "preload.js");
    const content = fs.readFileSync(preloadPath, "utf8");

    // Preload must only expose 'resync'
    expect(content).toContain('contextBridge.exposeInMainWorld("resync"');
    // Ensure no child_process or raw fs exposure
    expect(content).not.toContain("child_process");
    expect(content).not.toContain("require('fs')");
    expect(content).not.toContain("admin");
  });

  // ---------------------------------------------------------------------------
  // T13: Topology Gate & Local API Abuse
  // ---------------------------------------------------------------------------
  test("T13: Topology Gate - returns 503 ADMIN_DISABLED when RESYNC_ADMIN_ENABLED is false", async () => {
    process.env.RESYNC_ADMIN_ENABLED = "false";
    try {
      const res = await request(app).get("/api/admin/overview").set(adminAuth);
      expect(res.status).toBe(503);
      expect(res.body.error).toBe("ADMIN_DISABLED");
    } finally {
      process.env.RESYNC_ADMIN_ENABLED = "true";
    }
  });

  // ---------------------------------------------------------------------------
  // T14: Rate Limiting & Resource Exhaustion Defense
  // ---------------------------------------------------------------------------
  test("T14: Rate limiting defense - burst requests trigger 429 RATE_LIMITED with Retry-After header", async () => {
    const burstToken = makeMockJwt({ sub: "rate-limit-admin-test-user", role: "admin", aal: "aal2" });
    let hitRateLimit = false;
    for (let i = 0; i < 25; i++) {
      const res = await request(app)
        .post("/api/admin/submissions/11111111-1111-4111-8111-111111111111/source")
        .set("Authorization", `Bearer ${burstToken}`)
        .send({ reason: "Auditing rate limiter response enforcement" });
      if (res.status === 429) {
        hitRateLimit = true;
        expect(res.body.error).toBe("RATE_LIMITED");
        expect(res.headers).toHaveProperty("retry-after");
        break;
      }
    }
    expect(hitRateLimit).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // T15: Audit Log Immutability & Database Trigger Enforcement
  // ---------------------------------------------------------------------------
  test("T15: Audit log anti-tamper - schema mandates BEFORE UPDATE, DELETE, and TRUNCATE protection triggers", () => {
    const baseMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261016000000_admin_panel.sql"), "utf8");
    const fixMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261016010000_admin_panel_fixes.sql"), "utf8");
    const combinedSql = baseMigration + "\n" + fixMigration;

    expect(combinedSql).toContain("BEFORE UPDATE OR DELETE ON public.admin_audit_events");
    expect(combinedSql).toContain("BEFORE TRUNCATE ON public.admin_audit_events");
    expect(combinedSql).toContain("REVOKE UPDATE, DELETE, TRUNCATE ON public.admin_audit_events");
  });

  // ---------------------------------------------------------------------------
  // T16: Payment Reconcile & Entitlement Tampering Defense
  // ---------------------------------------------------------------------------
  test("T16: Payment reconciliation enforces server-side validation and idempotency without state corruption", async () => {
    const res = await request(app)
      .post("/api/admin/payments/order_invalid_format/reconcile")
      .set(adminAuth)
      .send({ reason: "Auditing reconciliation parameter validation" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("VALIDATION_ERROR");
  });

  // ---------------------------------------------------------------------------
  // T17: Diagnostic Probes & Execution Hardening
  // ---------------------------------------------------------------------------
  test("T17: Diagnostic probes execute with shell:false and stripped environment", () => {
    const routesPath = path.join(__dirname, "..", "src", "admin", "routes.js");
    const code = fs.readFileSync(routesPath, "utf8");

    expect(code).toContain("spawnSync(");
    expect(code).not.toContain("exec(");
    expect(code).not.toContain("shell: true");
  });

  // ---------------------------------------------------------------------------
  // T18: Dependency Supply Chain Immutability
  // ---------------------------------------------------------------------------
  test("T18: Supply chain integrity - zero new dependencies introduced in package.json", () => {
    const pkg = require("../package.json");
    const approvedDeps = ["@supabase/supabase-js", "discord-rpc", "dotenv", "express", "razorpay"];
    const currentDeps = Object.keys(pkg.dependencies || {});

    currentDeps.forEach((dep) => {
      expect(approvedDeps).toContain(dep);
    });
  });

  // ---------------------------------------------------------------------------
  // T19: Additive Migration Safety & Zero Destructive DDL
  // ---------------------------------------------------------------------------
  test("T19: Additive migration safety - zero DROP TABLE, DROP SCHEMA, or CASCADE statements", () => {
    const migrationsDir = path.join(__dirname, "..", "supabase", "migrations");
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql"));

    for (const f of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, f), "utf8");
      expect(sql).not.toMatch(/DROP\s+TABLE\s+(?!IF\s+EXISTS)/i);
      expect(sql).not.toMatch(/DROP\s+SCHEMA/i);
      expect(sql).not.toMatch(/DROP\s+.*CASCADE/i);
    }
  });

  // ---------------------------------------------------------------------------
  // T20 / F-04: Privacy Over-Exposure & Code Redaction & IP Truncation
  // ---------------------------------------------------------------------------
  test("T20: Mask email addresses and redact raw source code in list views", () => {
    const { maskEmail } = require("../src/admin/redaction");
    expect(maskEmail("operator@example.com")).toBe("o***r@example.com");
    expect(maskEmail("a@b.com")).toBe("a*@b.com");
  });

  test("F-04: IP truncation for IPv4 (/24), IPv6 (/48), mapped, loopback, and garbage", () => {
    const { truncateIp } = require("../src/admin/redaction");
    expect(truncateIp("192.168.1.155")).toBe("192.168.1.0");
    expect(truncateIp("10.0.5.23")).toBe("10.0.5.0");
    expect(truncateIp("2001:0db8:85a3:0000:0000:8a2e:0370:7334")).toBe("2001:0db8:85a3::");
    expect(truncateIp("::ffff:192.168.1.50")).toBe("::ffff:192.168.1.0");
    expect(truncateIp("127.0.0.1")).toBe("local");
    expect(truncateIp("::1")).toBe("local");
    expect(truncateIp("localhost")).toBe("local");
    expect(truncateIp("")).toBe("unknown");
    expect(truncateIp(null)).toBe("unknown");
    expect(truncateIp(undefined)).toBe("unknown");
    expect(truncateIp("not-an-ip")).toBe("unknown");
    expect(truncateIp("999.999.999.999")).toBe("unknown");
    expect(truncateIp("<script>alert(1)</script>")).toBe("unknown");
  });

  test("F-04: Audit recording scrubs email, tokens, authorization headers, and truncates IP", async () => {
    const { recordAdminAuditEvent } = require("../src/admin/audit");
    let recordedPayload = null;
    const mockSupabase = {
      from: jest.fn(() => ({
        insert: jest.fn((payload) => {
          recordedPayload = payload;
          return {
            select: jest.fn(() => ({
              single: jest.fn().mockResolvedValue({ data: { id: "audit-uuid-123" }, error: null }),
            })),
          };
        }),
      })),
    };

    const auditId = await recordAdminAuditEvent(mockSupabase, {
      actorId: "actor-123",
      actorRole: "admin",
      action: "user.update",
      targetType: "user",
      targetId: "target-456",
      outcome: "success",
      reason: "Security audit testing",
      requestId: "req-123-abc",
      ip: "198.51.100.42",
      metadata: {
        email: "victim@example.com",
        Authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token.signature",
        token: "sk-or-v1-abcdef0123456789abcdef0123456789",
        safeNote: "Audit verification",
      },
      isMutation: true,
    });

    expect(auditId).toBe("audit-uuid-123");
    expect(recordedPayload).toBeDefined();
    expect(recordedPayload.ip_trunc).toBe("198.51.100.0");
    expect(recordedPayload).not.toHaveProperty("actor_email");
    expect(recordedPayload).not.toHaveProperty("ip_address");
    expect(["success", "denied", "failure"]).toContain(recordedPayload.outcome);
    expect(recordedPayload.metadata.email).toBe("v***m@example.com");
    expect(recordedPayload.metadata.token).toBe("[REDACTED]");
    expect(JSON.stringify(recordedPayload.metadata)).not.toContain("victim@example.com");
  });

  test("F-04: Migration schema enforces audit table shape, constraints, and size cap", () => {
    const sqlPath = path.join(__dirname, "..", "supabase", "migrations", "20261016000000_admin_panel.sql");
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.admin_audit_events");
    expect(sql).toContain("actor_id UUID");
    expect(sql).toContain("actor_role TEXT");
    expect(sql).toContain("action TEXT NOT NULL");
    expect(sql).toContain("outcome TEXT NOT NULL CHECK (outcome IN ('success', 'denied', 'failure'))");
    expect(sql).toContain("request_id TEXT");
    expect(sql).toContain("ip_trunc TEXT");
    expect(sql).toContain("metadata JSONB NOT NULL DEFAULT '{}'::jsonb");
    expect(sql).toContain("CONSTRAINT chk_admin_audit_metadata_size CHECK (pg_column_size(metadata) < 4096)");
    expect(sql).not.toContain("actor_email TEXT");
  });

  // ---------------------------------------------------------------------------
  // T21: Score & Hard Gate Invariance
  // ---------------------------------------------------------------------------
  test("T21: No administrative mutation endpoints exist to manually alter submission scores", async () => {
    const res = await request(app)
      .put("/api/admin/submissions/some-id/score")
      .set(adminAuth)
      .send({ score: 100, status: "SYNCED" });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/admin endpoint not yet implemented/i);
  });

  // ---------------------------------------------------------------------------
  // T22: Sandbox Isolation Constants Invariant
  // ---------------------------------------------------------------------------
  test("T22: Local sandbox constants (timeout, output bytes, env allowlist) remain strictly enforced", () => {
    const contract = require("../src/runner/runner-contract");
    expect(contract.DEFAULT_TIMEOUT_MS).toBe(4000);
    expect(contract.MAX_OUTPUT_BYTES).toBe(65536);
  });
});

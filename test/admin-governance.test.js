/**
 * Re-Sync Admin Governance, Approvals, Payments & Email Operations Test Suite
 * Validates:
 * 1. Dual-control approvals & Two-person rule enforcement (self-approval rejection)
 * 2. Plan-specific payment reconciliation (Specialist 99900 paise & Architect 199900 paise)
 * 3. Email outbox inspection, recipient masking, retry mutation, and health
 * 4. Incident tracking and lifecycle updates
 * 5. Challenge draft approval, release versioning, and version rollback
 * 6. Audit ledger export and cryptographic integrity verification
 * 7. Backup and Disaster Recovery status
 * 8. Strict Origin, Host, and Sec-Fetch-Site loopback boundary enforcement
 */

const request = require("supertest");
const crypto = require("crypto");
const { makeMockJwt, adminTokenAal2 } = require("./admin-test-tokens");

const secondAdminToken = makeMockJwt({
  sub: "admin-user-789",
  aal: "aal2",
  amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) }],
});

// Setup Supabase Mock
jest.mock("@supabase/supabase-js", () => {
  const { makeMockJwt, adminTokenAal2 } = require("./admin-test-tokens");
  const secondToken = makeMockJwt({
    sub: "admin-user-789",
    aal: "aal2",
    amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) }],
  });

  // In-memory data tables
  const db = {
    payment_orders: [
      {
        order_id: "order_spec123",
        user_id: "user-spec-1",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      },
      {
        order_id: "order_arch456",
        user_id: "user-arch-2",
        plan_id: "architect_monthly",
        amount: 199900,
        currency: "INR",
        status: "created",
      },
      {
        order_id: "order_mismatch789",
        user_id: "user-spec-1",
        plan_id: "specialist_monthly",
        amount: 99900,
        currency: "INR",
        status: "created",
      },
    ],
    entitlements: [],
    user_roles: [
      { user_id: "admin-user-456", role: "admin", clearance_tier: "OPERATOR" },
      { user_id: "admin-user-789", role: "admin", clearance_tier: "OPERATOR" },
      { user_id: "user-spec-1", role: "user", clearance_tier: "FREE" },
      { user_id: "user-arch-2", role: "user", clearance_tier: "FREE" },
    ],
    email_outbox: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        idempotency_key: "idem-email-1",
        user_id: "user-spec-1",
        order_id: "order_spec_123",
        email_type: "purchase_receipt",
        recipient_email: "alice_operator@example.com",
        subject: "Payment Confirmation",
        payload: {},
        status: "failed",
        attempts: 1,
        error_message: "SMTP timeout",
        created_at: new Date().toISOString(),
      },
    ],
    admin_approval_requests: [
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        action_type: "role_change",
        target_type: "user",
        target_id: "user-spec-1",
        payload: { newRole: "admin" },
        requester_id: "admin-user-456", // Created by admin-user-456
        status: "pending",
        reason: "Promote senior operator to admin",
        expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        created_at: new Date().toISOString(),
      },
      {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        action_type: "manual_grant",
        target_type: "user",
        target_id: "user-arch-2",
        payload: { tier: "ARCHITECT" },
        requester_id: "admin-user-789", // Created by admin-user-789
        status: "pending",
        reason: "Compensatory access grant",
        expires_at: new Date(Date.now() - 1000).toISOString(), // Expired!
        created_at: new Date().toISOString(),
      },
    ],
    admin_incidents: [
      {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        title: "Sandbox container memory spike",
        severity: "medium",
        description: "Memory threshold reached on runner node 3",
        affected_service: "runner",
        status: "open",
        reporter_id: "admin-user-456",
        created_at: new Date().toISOString(),
      },
    ],
    challenge_drafts: [
      {
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        challenge_id: "med-async-queue",
        title: "Async Queue Implementation",
        tier: "SPECIALIST",
        status: "draft",
        description: "Build an async task queue with concurrency control",
        created_at: new Date().toISOString(),
      },
      {
        id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
        challenge_id: "hard-consensus-raft",
        title: "Raft Consensus Core",
        tier: "ARCHITECT",
        status: "approved",
        description: "Implement leader election and log replication",
        created_at: new Date().toISOString(),
      },
    ],
    challenge_releases: [
      {
        id: "11111111-2222-4333-8444-555555555555",
        challenge_id: "med-async-queue",
        version: 1,
        title: "Async Queue Implementation v1",
        tier: "SPECIALIST",
        is_active: true,
      },
    ],
    admin_audit_events: [
      {
        id: "audit-001",
        occurred_at: "2026-10-17T10:00:00.000Z",
        actor_id: "admin-user-456",
        actor_role: "admin",
        action: "login.success",
        outcome: "success",
        reason: "Initial login",
        request_id: "req-1",
        ip_trunc: "127.0.0.1",
        metadata: {},
      },
      {
        id: "audit-002",
        occurred_at: "2026-10-17T11:00:00.000Z",
        actor_id: "admin-user-456",
        actor_role: "admin",
        action: "user.role.update",
        outcome: "success",
        reason: "Promote operator",
        request_id: "req-2",
        ip_trunc: "127.0.0.1",
        metadata: {},
      },
    ],
  };

  const mockFrom = jest.fn((table) => {
    return {
      select: jest.fn((cols, opts) => {
        const items = db[table] || [];
        return {
          eq: jest.fn((col, val) => ({
            single: jest.fn().mockImplementation(() => {
              const found = items.find((r) => r[col] === val);
              return Promise.resolve({ data: found || null, error: found ? null : { message: "Not found" } });
            }),
            eq: jest.fn((col2, val2) => ({
              single: jest.fn().mockImplementation(() => {
                const found = items.find((r) => r[col] === val && r[col2] === val2);
                return Promise.resolve({ data: found || null, error: found ? null : { message: "Not found" } });
              }),
            })),
            order: jest.fn().mockReturnThis(),
            limit: jest.fn().mockImplementation((n) => {
              const matched = items.filter((r) => r[col] === val);
              return Promise.resolve({ data: matched.slice(0, n), error: null });
            }),
            range: jest.fn().mockImplementation((from, to) => {
              const matched = items.filter((r) => r[col] === val);
              return Promise.resolve({ data: matched.slice(from, to + 1), count: matched.length, error: null });
            }),
          })),
          order: jest.fn().mockReturnThis(),
          range: jest.fn().mockImplementation((from, to) => {
            return Promise.resolve({ data: items.slice(from, to + 1), count: items.length, error: null });
          }),
          limit: jest.fn().mockImplementation((n) => {
            return Promise.resolve({ data: items.slice(0, n), error: null });
          }),
          single: jest.fn().mockImplementation(() => {
            return Promise.resolve({ data: items[0] || null, error: null });
          }),
        };
      }),
      insert: jest.fn((payload) => {
        const id = payload.id || "new-generated-uuid-" + Date.now();
        const record = { id, ...payload };
        if (db[table]) db[table].push(record);
        return {
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data: record, error: null }),
          }),
        };
      }),
      update: jest.fn((updatePayload) => ({
        eq: jest.fn((col, val) => {
          if (db[table]) {
            db[table].forEach((item) => {
              if (item[col] === val) {
                Object.assign(item, updatePayload);
              }
            });
          }
          return {
            select: jest.fn().mockReturnValue({
              single: jest.fn().mockImplementation(() => {
                const found = (db[table] || []).find((r) => r[col] === val);
                return Promise.resolve({ data: found || null, error: null });
              }),
            }),
          };
        }),
      })),
      upsert: jest.fn((payload) => {
        if (db[table]) {
          const idx = db[table].findIndex((r) => r.user_id === payload.user_id && r.plan_id === payload.plan_id);
          if (idx >= 0) db[table][idx] = { ...db[table][idx], ...payload };
          else db[table].push(payload);
        }
        return Promise.resolve({ data: payload, error: null });
      }),
      eq: jest.fn().mockReturnThis(),
    };
  });

  const mockGetUser = jest.fn((token) => {
    if (token && typeof token === "string" && token.includes(".")) {
      try {
        const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
        return Promise.resolve({
          data: {
            user: {
              id: payload.sub || "admin-user-456",
              app_metadata: { role: "admin", aal: payload.aal || "aal2" },
              user_metadata: {},
              aal: payload.aal || "aal2",
              last_sign_in_at: new Date().toISOString(),
            },
          },
          error: null,
        });
      } catch (e) {}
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

const app = require("../src/server");

describe("Admin Governance, Dual-Control & Operational Hardening", () => {
  const adminAuth = { Authorization: `Bearer ${adminTokenAal2}` };
  const secondAdminAuth = { Authorization: `Bearer ${secondAdminToken}` };

  beforeAll(() => {
    process.env.RESYNC_ADMIN_ENABLED = "true";
  });

  // ---------------------------------------------------------------------------
  // 1. Dual-Control Approvals & Two-Person Rule
  // ---------------------------------------------------------------------------
  describe("Dual-Control Approvals & Two-Person Rule", () => {
    test("POST /api/admin/approvals creates a pending approval request", async () => {
      const res = await request(app)
        .post("/api/admin/approvals")
        .set(adminAuth)
        .send({
          action_type: "role_change",
          target_type: "user",
          target_id: "user-spec-1",
          payload: { role: "specialist" },
          reason: "Approve user role upgrade after verification",
          expires_in_hours: 24,
        });

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body.approval.status).toBe("pending");
      expect(res.body.approval.requester_id).toBe("admin-user-456");
    });

    test("POST /api/admin/approvals/:id/decide rejects self-approval with 403 FORBIDDEN", async () => {
      // admin-user-456 created bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb
      const res = await request(app)
        .post("/api/admin/approvals/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/decide")
        .set(adminAuth) // Same admin attempting to self-approve!
        .send({
          action: "approve",
          reason: "I approve my own request immediately",
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("FORBIDDEN");
      expect(res.body.message).toMatch(/self-approval is forbidden/i);
    });

    test("POST /api/admin/approvals/:id/decide succeeds when approved by a second admin", async () => {
      // admin-user-789 approves the request created by admin-user-456
      const res = await request(app)
        .post("/api/admin/approvals/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/decide")
        .set(secondAdminAuth)
        .send({
          action: "approve",
          reason: "Peer review verified operator meets requirements",
        });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.status).toBe("approved");
    });

    test("POST /api/admin/approvals/:id/decide rejects expired approval request with 400 EXPIRED", async () => {
      // cccccccc-cccc-4ccc-8ccc-cccccccccccc has an expired timestamp
      const res = await request(app)
        .post("/api/admin/approvals/cccccccc-cccc-4ccc-8ccc-cccccccccccc/decide")
        .set(adminAuth)
        .send({
          action: "approve",
          reason: "Late review of grant request",
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("EXPIRED");
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Plan-Specific Payment Reconciliation
  // ---------------------------------------------------------------------------
  describe("Plan-Specific Payment Reconciliation (Specialist & Architect)", () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
    });

    test("POST /api/admin/payments/reconcile successfully reconciles Specialist Monthly (99900 paise)", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_key";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: "order_spec123",
          amount: 99900,
          currency: "INR",
          status: "paid",
        }),
      });

      const res = await request(app)
        .post("/api/admin/payments/order_spec123/reconcile")
        .set(adminAuth)
        .send({ reason: "Reconcile specialist subscription webhook dropped" });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.status).toBe("paid");
    });

    test("POST /api/admin/payments/reconcile successfully reconciles Architect Monthly (199900 paise)", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_key";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: "order_arch456",
          amount: 199900,
          currency: "INR",
          status: "paid",
        }),
      });

      const res = await request(app)
        .post("/api/admin/payments/order_arch456/reconcile")
        .set(adminAuth)
        .send({ reason: "Reconcile architect subscription after provider sync" });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.status).toBe("paid");
    });

    test("POST /api/admin/payments/reconcile rejects amount mismatch", async () => {
      process.env.RAZORPAY_KEY_ID = "rzp_test_key";
      process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: "order_mismatch789",
          amount: 49900, // Tampered amount
          currency: "INR",
          status: "paid",
        }),
      });

      const res = await request(app)
        .post("/api/admin/payments/order_mismatch789/reconcile")
        .set(adminAuth)
        .send({ reason: "Investigating price tampering attempt" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("VALIDATION_ERROR");
      expect(res.body.message).toMatch(/amount or currency mismatch/i);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Email Outbox Operations & Health
  // ---------------------------------------------------------------------------
  describe("Email Outbox Operations & Health", () => {
    test("GET /api/admin/email/outbox returns masked recipient email addresses", async () => {
      const res = await request(app)
        .get("/api/admin/email/outbox")
        .set(adminAuth);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThan(0);
      const emailItem = res.body.items[0];
      expect(emailItem.recipient_email).not.toBe("alice_operator@example.com");
      expect(emailItem.recipient_email).toMatch(/\*+/); // Masked
    });

    test("POST /api/admin/email/outbox/:id/retry re-queues failed email and increments attempts", async () => {
      const res = await request(app)
        .post("/api/admin/email/outbox/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/retry")
        .set(adminAuth)
        .send({ reason: "Retry delivery after SMTP configuration restored" });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.status).toBe("queued");
      expect(res.body.attempts).toBe(2);
    });

    test("GET /api/admin/email/health returns email provider status and queue counts", async () => {
      const res = await request(app)
        .get("/api/admin/email/health")
        .set(adminAuth);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body).toHaveProperty("provider");
      expect(res.body).toHaveProperty("counts");
      expect(res.body.status).toBe("healthy");
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Incident Tracking
  // ---------------------------------------------------------------------------
  describe("Incident Tracking & Lifecycle Updates", () => {
    test("POST /api/admin/incidents logs new operational incident", async () => {
      const res = await request(app)
        .post("/api/admin/incidents")
        .set(adminAuth)
        .send({
          title: "Elevated latency on AI advisor stream",
          severity: "high",
          description: "P99 latency crossed 3500ms on client queries",
          affected_service: "ai-advisor",
          reason: "Automated trigger from monitoring telemetry",
        });

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body.incident.status).toBe("open");
    });

    test("PUT /api/admin/incidents/:id updates incident to resolved with notes", async () => {
      const res = await request(app)
        .put("/api/admin/incidents/dddddddd-dddd-4ddd-8ddd-dddddddddddd")
        .set(adminAuth)
        .send({
          status: "resolved",
          mitigation_notes: "Runner node restarted and memory returned to baseline",
          reason: "Mitigation verified by telemetry metrics",
        });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Challenge Governance: Draft Approval, Version Release & Rollback
  // ---------------------------------------------------------------------------
  describe("Challenge Governance & Versioning", () => {
    test("POST /api/admin/challenge-drafts/:id/approve approves challenge draft", async () => {
      const res = await request(app)
        .post("/api/admin/challenge-drafts/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee/approve")
        .set(adminAuth)
        .send({ reason: "Review completed: AST test suite meets safety standards" });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.status).toBe("approved");
    });

    test("POST /api/admin/challenge-drafts/:id/release releases approved draft as new version", async () => {
      const res = await request(app)
        .post("/api/admin/challenge-drafts/ffffffff-ffff-4fff-8fff-ffffffffffff/release")
        .set(adminAuth)
        .send({
          release_notes: "Initial release of Raft Consensus challenge module",
          reason: "Curriculum sign-off complete",
        });

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body).toHaveProperty("version");
    });

    test("POST /api/admin/challenges/:id/rollback restores prior challenge release version", async () => {
      const res = await request(app)
        .post("/api/admin/challenges/med-async-queue/rollback")
        .set(adminAuth)
        .send({
          targetVersion: 1,
          reason: "Rollback to stable v1 due to test runner race condition in v2",
        });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.activeVersion).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 6. Audit Export & Cryptographic Integrity Verification
  // ---------------------------------------------------------------------------
  describe("Audit Ledger Export & Cryptographic Verification", () => {
    test("POST /api/admin/audit/export exports audit log records", async () => {
      const res = await request(app)
        .post("/api/admin/audit/export")
        .set(adminAuth)
        .send({
          format: "json",
          reason: "Quarterly governance and compliance export",
        });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(Array.isArray(res.body.items)).toBe(true);
    });

    test("GET /api/admin/audit/integrity verifies chronological continuity and hash chain", async () => {
      const res = await request(app)
        .get("/api/admin/audit/integrity")
        .set(adminAuth);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.verified).toBe(true);
      expect(typeof res.body.integrityHash).toBe("string");
      expect(res.body.integrityHash).not.toBe("none");
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Backup and Disaster Recovery Status
  // ---------------------------------------------------------------------------
  describe("Backup and Disaster Recovery Status", () => {
    test("GET /api/admin/backup/status reports managed PITR window and target SLAs", async () => {
      const res = await request(app)
        .get("/api/admin/backup/status")
        .set(adminAuth);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.database.managedPitr).toBe(true);
      expect(res.body.database.rpoTarget).toBe("5m");
      expect(res.body.database.rtoTarget).toBe("1h");
      expect(res.body.schemaVersion).toBe("20261017010000");
    });
  });

  // ---------------------------------------------------------------------------
  // 8. Strict Loopback and Origin Boundary Defense
  // ---------------------------------------------------------------------------
  describe("Strict Loopback and Origin Boundary Defense", () => {
    test("Rejects cross-origin request from untrusted origin with 403", async () => {
      const res = await request(app)
        .get("/api/admin/overview")
        .set(adminAuth)
        .set("Origin", "https://malicious-site.com");

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("FORBIDDEN");
    });

    test("Rejects opaque origin null with 403", async () => {
      const res = await request(app)
        .get("/api/admin/overview")
        .set(adminAuth)
        .set("Origin", "null");

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("FORBIDDEN");
    });

    test("Rejects cross-site Sec-Fetch-Site with 403", async () => {
      const res = await request(app)
        .get("/api/admin/overview")
        .set(adminAuth)
        .set("Sec-Fetch-Site", "cross-site");

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("FORBIDDEN");
    });

    test("Rejects external Host header with 403", async () => {
      const res = await request(app)
        .get("/api/admin/overview")
        .set(adminAuth)
        .set("Host", "attacker.com");

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("FORBIDDEN");
    });
  });
});

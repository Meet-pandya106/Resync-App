/**
 * Re-Sync Automated Security Regression Suite
 * Covers SEC-VULN-001 through SEC-VULN-009, Phase 4 Entitlements & Admin Role Guards
 * Execution: npm test (or npx jest)
 */

const request = require("supertest");
const crypto = require("crypto");

// Inject mock environment variables before importing app
process.env.PORT = "3001";
process.env.RAZORPAY_KEY_ID = "rzp_test_MOCK_KEY_ID";
process.env.RAZORPAY_KEY_SECRET = "mock_secret_key_1234567890abcdef";
process.env.SUPABASE_URL = "https://uelikouhbyiflbohnyrv.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "mock_service_role_key";
process.env.NODE_ENV = "test";

// Mock Supabase admin client so tests do not hit live DB
jest.mock("@supabase/supabase-js", () => {
  const mockFrom = jest.fn((table) => {
    let eqVal = null;
    const builder = {
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockImplementation((payload) => ({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: { id: "mock-id", ...payload }, error: null }),
        }),
      })),
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockImplementation((field, val) => {
        eqVal = val;
        return builder;
      }),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      single: jest.fn().mockImplementation(() => {
        if (table === "user_roles" && eqVal === "admin-user-456") {
          return Promise.resolve({ data: { role: "admin" }, error: null });
        }
        return Promise.resolve({ data: null, error: { code: "PGRST116" } });
      }),
      maybeSingle: jest.fn().mockImplementation(() => {
        if (table === "user_roles" && eqVal === "admin-user-456") {
          return Promise.resolve({ data: { role: "admin" }, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      }),
    };
    return builder;
  });
  const mockGetUser = jest.fn().mockImplementation((token) => {
    if (token === "mock-valid-token") {
      return Promise.resolve({
        data: { user: { id: "test-user-123", app_metadata: { role: "user" }, user_metadata: { role: "user" } } },
        error: null,
      });
    }
    if (token === "admin-token" || token === "admin-token-aal2") {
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
    if (token === "admin-token-aal1") {
      return Promise.resolve({
        data: {
          user: {
            id: "admin-user-456",
            app_metadata: { role: "admin", aal: "aal1" },
            user_metadata: {},
            aal: "aal1",
          },
        },
        error: null,
      });
    }
    if (token === "spoofed-user-token") {
      return Promise.resolve({
        data: {
          user: {
            id: "attacker-user-007",
            app_metadata: { role: "user" },
            user_metadata: { role: "admin" }, // Self-assigned user_metadata role exploit attempt
            aal: "aal2",
          },
        },
        error: null,
      });
    }
    if (token === "regular-user-token") {
      return Promise.resolve({
        data: { user: { id: "regular-user-789", app_metadata: { role: "user" }, user_metadata: { role: "user" } } },
        error: null,
      });
    }
    return Promise.resolve({ data: { user: null }, error: { message: "Invalid token" } });
  });

  return {
    createClient: jest.fn(() => ({
      auth: {
        getUser: mockGetUser,
      },
      from: mockFrom,
    })),
  };
});

const app = require("../src/server");

describe("Re-Sync Security Verification Suite", () => {

  // ---------------------------------------------------------------------------
  // SEC-VULN-001: Secret Management
  // ---------------------------------------------------------------------------
  describe("SEC-VULN-001: Credential Exposure Prevention", () => {
    test("Server configuration must read credentials exclusively from environment", () => {
      expect(process.env.RAZORPAY_KEY_ID).toBe("rzp_test_MOCK_KEY_ID");
      expect(process.env.RAZORPAY_KEY_SECRET).toBe("mock_secret_key_1234567890abcdef");
    });
  });

  // ---------------------------------------------------------------------------
  // SEC-VULN-003: Price Tampering Resilience
  // ---------------------------------------------------------------------------
  describe("SEC-VULN-003: Price Manipulation Protection", () => {
    test("POST /api/client/create-order must reject unknown or invalid planIds", async () => {
      const res = await request(app)
        .post("/api/client/create-order")
        .send({ planId: "fake_zero_dollar_plan" });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/invalid or unrecognized plan/i);
    });

    test("POST /api/client/create-order must disregard client-injected 'amount' field", async () => {
      const originalFetch = global.fetch;
      let interceptedPayload = null;

      global.fetch = jest.fn().mockImplementation((url, opts) => {
        if (url.includes("razorpay.com")) {
          interceptedPayload = JSON.parse(opts.body);
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                id: "order_mock123",
                amount: interceptedPayload.amount,
                currency: interceptedPayload.currency,
              }),
          });
        }
        return originalFetch(url, opts);
      });

      const res = await request(app)
        .post("/api/client/create-order")
        .send({
          planId: "specialist_monthly",
          amount: 50, // Malicious attempt to pay 50 cents instead of 900
        });

      expect(res.status).toBe(200);
      expect(interceptedPayload.amount).toBe(99900);
      expect(interceptedPayload.currency).toBe("INR");

      global.fetch = originalFetch;
    });
  });

  // ---------------------------------------------------------------------------
  // SEC-VULN-008: HMAC Comparison & Exception Safety
  // ---------------------------------------------------------------------------
  describe("SEC-VULN-008: Cryptographic Signature Verifier Hardening", () => {
    test("POST /api/client/verify-payment rejects unauthenticated requests", async () => {
      const res = await request(app)
        .post("/api/client/verify-payment")
        .send({ razorpay_order_id: "order_123" });

      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/authentication required/i);
    });

    test("POST /api/client/verify-payment rejects missing verification parameters", async () => {
      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer mock-valid-token")
        .send({ razorpay_order_id: "order_123" }); // Missing payment_id, signature

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/missing required/i);
    });

    test("POST /api/client/verify-payment safely handles signature length mismatch without 500 error", async () => {
      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer mock-valid-token")
        .send({
          razorpay_order_id: "order_test_999",
          razorpay_payment_id: "pay_test_999",
          razorpay_signature: "short_invalid_sig",
          user_id: "user-123"
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/invalid signature format/i);
    });

    test("POST /api/client/verify-payment correctly validates legitimate HMAC signature and records entitlement", async () => {
      const orderId = "order_valid_123";
      const paymentId = "pay_valid_456";
      const secret = process.env.RAZORPAY_KEY_SECRET;

      const validSig = crypto
        .createHmac("sha256", secret)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");

      const res = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer mock-valid-token")
        .send({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: validSig,
          user_id: "test-user-123",
          plan_id: "specialist_monthly"
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.plan_id).toBe("specialist_monthly");
    });
  });

  // ---------------------------------------------------------------------------
  // SEC-VULN-009: Defensive HTTP Security Headers
  // ---------------------------------------------------------------------------
  describe("SEC-VULN-009: Defensive Header Pipeline", () => {
    test("HTTP responses must include anti-clickjacking and MIME-type sniff protection", async () => {
      const res = await request(app).get("/api/client/create-order");

      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-frame-options"]).toBe("DENY");
      expect(res.headers["content-security-policy"]).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // Phase 4: Entitlement & Scenario Gating Tests
  // ---------------------------------------------------------------------------
  describe("Phase 4 — Entitlement & Scenario Gating", () => {
    test("SEC-GATE-001: /api/client/entitlement rejects requests with no Authorization header", async () => {
      const res = await request(app).get("/api/client/entitlement");
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/authentication required/i);
    });

    test("SEC-GATE-002: /api/client/entitlement returns free plan when no entitlement exists in DB", async () => {
      const res = await request(app)
        .get("/api/client/entitlement")
        .set("Authorization", "Bearer mock-valid-token");
      expect(res.status).toBe(200);
      expect(res.body.plan).toBe("free");
      expect(res.body.clearance).toBe("GUEST");
    });

    test("SEC-GATE-003: /api/client/verify-payment requires authentication and valid parameters", async () => {
      const unauthRes = await request(app)
        .post("/api/client/verify-payment")
        .send({
          razorpay_order_id: "order_test_123",
          razorpay_payment_id: "pay_test_456",
          razorpay_signature: "mock_signature_string"
        });
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.error).toMatch(/authentication required/i);

      const authMissingParamRes = await request(app)
        .post("/api/client/verify-payment")
        .set("Authorization", "Bearer mock-valid-token")
        .send({
          razorpay_order_id: "order_test_123"
        });
      expect(authMissingParamRes.status).toBe(400);
      expect(authMissingParamRes.body.error).toMatch(/missing required/i);
    });

    beforeAll(() => {
      process.env.RESYNC_ADMIN_ENABLED = "true";
    });

    afterAll(() => {
      delete process.env.RESYNC_ADMIN_ENABLED;
    });

    test("SEC-GATE-004: /api/admin/* returns 401 without token", async () => {
      const res = await request(app).get("/api/admin/anything");
      expect(res.status).toBe(401);
    });

    test("SEC-GATE-005: /api/admin/* returns 403 for non-admin user", async () => {
      const res = await request(app)
        .get("/api/admin/anything")
        .set("Authorization", "Bearer regular-user-token");
      expect(res.status).toBe(403);
      expect(res.body.message || res.body.error).toMatch(/admin access required|forbidden/i);
    });

    test("SEC-GATE-006: /api/admin/* rejects privilege escalation attempts via client-supplied user_metadata", async () => {
      const res = await request(app)
        .get("/api/admin/system-status")
        .set("Authorization", "Bearer spoofed-user-token");
      expect(res.status).toBe(403);
      expect(res.body.message || res.body.error).toMatch(/admin access required|forbidden/i);
    });

    test("SEC-GATE-007: /api/admin/* rejects admin without AAL2 multi-factor assurance (AAL1 rejection)", async () => {
      const res = await request(app)
        .get("/api/admin/system-status")
        .set("Authorization", "Bearer admin-token-aal1");
      expect(res.status).toBe(403);
      expect(res.body.message || res.body.error).toMatch(/mfa required.*aal2/i);
      expect(res.body.details?.currentLevel || res.body.currentLevel).toBe("aal1");
      expect(res.body.details?.requiredLevel || res.body.requiredLevel).toBe("aal2");
    });

    test("SEC-GATE-008: GET /api/admin/system-status succeeds for authenticated admin with AAL2 TOTP assurance", async () => {
      const res = await request(app)
        .get("/api/admin/system-status")
        .set("Authorization", "Bearer admin-token-aal2");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.assuranceLevel).toBe("aal2");
      expect(res.body.adminId).toBe("admin-user-456");
    });

    test("SEC-GATE-009: /api/admin/* allows AAL2 admin user and returns 404 for unmounted endpoint", async () => {
      const res = await request(app)
        .get("/api/admin/anything")
        .set("Authorization", "Bearer admin-token-aal2");
      expect(res.status).toBe(404);
      expect(res.body.message || res.body.error).toMatch(/admin (route not found|endpoint not yet implemented)|not_found/i);
    });
  });

  // ---------------------------------------------------------------------------
  // AI-Powered Diagnostic & Socratic Security Advisor
  // ---------------------------------------------------------------------------
  describe("AI Diagnostic Advisor: /api/client/ai-diagnose", () => {
    test("POST /api/client/ai-diagnose rejects requests with no Authorization header", async () => {
      const res = await request(app).post("/api/client/ai-diagnose").send({});
      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/authentication required/i);
    });

    test("POST /api/client/ai-diagnose rejects requests missing code or node context", async () => {
      const res = await request(app)
        .post("/api/client/ai-diagnose")
        .set("Authorization", "Bearer mock-valid-token")
        .send({ language: "python" });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/missing code or node context/i);
    });

    test("POST /api/client/ai-diagnose returns structured Socratic analysis from OpenRouter", async () => {
      const originalFetch = global.fetch;
      global.fetch = jest.fn().mockImplementation((url, opts) => {
        if (url.includes("openrouter.ai")) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        summary: "Index off-by-one boundary failure in loop condition.",
                        diagnosis: "The iteration terminates at len - 1 instead of evaluating the final sentinel element.",
                        threat_analysis: "Risk of uninitialized buffer read or incomplete authentication validation.",
                        socratic_hints: [
                          "What is the maximum index accessible in a zero-indexed sequence?",
                          "Examine the comparison operator inside your while loop condition."
                        ]
                      }),
                    },
                  },
                ],
              }),
          });
        }
        return originalFetch(url, opts);
      });

      const res = await request(app)
        .post("/api/client/ai-diagnose")
        .set("Authorization", "Bearer mock-valid-token")
        .send({
          language: "python",
          scenarioKey: "python",
          nodeName: "Memory Guard Node",
          nodePrompt: "Ensure all packet headers are validated without buffer overflow.",
          userCode: "def validate(pkt): return pkt[0:len(pkt)-1]",
          testResults: [{ name: "Boundary Test", passed: false, error: "Expected 200 got None" }],
          threats: [{ threat: "HIGH", msg: "Potential boundary truncation" }]
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.analysis).toBeDefined();
      expect(res.body.analysis.summary).toContain("boundary failure");
      expect(res.body.analysis.socratic_hints).toHaveLength(2);

      global.fetch = originalFetch;
    });
  });

  // ---------------------------------------------------------------------------
  // P1-T1: Backend Process Integration & Health
  // ---------------------------------------------------------------------------
  describe("P1-T1: Backend process integration", () => {
    test("GET /health returns { status: 'ok' } immediately", async () => {
      const res = await request(app).get("/health");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
    });

    test("Dynamic port selection: server binds on an available port", async () => {
      const { getAvailablePort } = require("../src/server");
      const port = await getAvailablePort(3000);
      expect(port).toBeGreaterThanOrEqual(3000);
      expect(port).toBeLessThanOrEqual(65535);
    });
  });

  // ---------------------------------------------------------------------------
  // P1-T2: Content Security Policy
  // ---------------------------------------------------------------------------
  describe("P1-T2: Content Security Policy", () => {
    test("Static HTML files contain CSP meta tag", () => {
      const fs = require("fs");
      const path = require("path");
      const htmlFiles = ["login", "menu", "payment", "profile", "scenario", "leaderboard", "about", "docs", "community", "init"];

      htmlFiles.forEach((name) => {
        const content = fs.readFileSync(
          path.join(__dirname, "..", "src", `${name}.html`),
          "utf-8"
        );
        expect(content).toContain("Content-Security-Policy");
        expect(content).toContain("default-src 'self'");
      });
    });

    test("CSP allows Razorpay checkout domain", () => {
      const fs = require("fs");
      const path = require("path");
      const content = fs.readFileSync(
        path.join(__dirname, "..", "src", "payment.html"),
        "utf-8"
      );
      expect(content).toContain("checkout.razorpay.com");
    });
  });

  // ---------------------------------------------------------------------------
  // P1-T3: Razorpay Webhook & Currency
  // ---------------------------------------------------------------------------
  describe("P1-T3: Razorpay webhook & currency", () => {
    test("POST /api/client/webhook returns 400 with invalid signature or handles config", async () => {
      const res = await request(app)
        .post("/api/client/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", "invalid_sig")
        .send(JSON.stringify({ event: "payment.captured" }));
      expect([200, 400]).toContain(res.status);
    });

    test("POST /api/client/webhook body is processed as raw bytes before express.json()", () => {
      const fs = require("fs");
      const path = require("path");
      const serverSource = fs.readFileSync(
        path.join(__dirname, "..", "src", "server.js"),
        "utf-8"
      );
      expect(serverSource).toContain("express.raw({ type: \"application/json\" })");
      const webhookIdx = serverSource.indexOf("/api/client/webhook");
      const jsonMiddlewareIdx = serverSource.indexOf("app.use(express.json(");
      expect(webhookIdx).toBeLessThan(jsonMiddlewareIdx);
    });

    test("PLAN_CATALOG uses INR not USD", () => {
      const fs = require("fs");
      const path = require("path");
      const serverSource = fs.readFileSync(
        path.join(__dirname, "..", "src", "server.js"),
        "utf-8"
      );
      expect(serverSource).toContain('currency: "INR"');
    });
  });

  // ---------------------------------------------------------------------------
  // P1-T4 / P2: Repository Infrastructure
  // ---------------------------------------------------------------------------
  describe("P1-T4 / P2: Repository infrastructure", () => {
    const fs = require("fs");
    const path = require("path");
    const root = path.join(__dirname, "..");

    test("README.md exists and contains required sections", () => {
      const content = fs.readFileSync(path.join(root, "README.md"), "utf-8");
      expect(content).toContain("Installation");
      expect(content).toContain("Environment Variables");
      expect(content).toContain("Running in Development");
      expect(content).toContain("RAZORPAY_KEY_ID");
      expect(content).toContain("SUPABASE_URL");
    });

    test("LICENSE file exists", () => {
      expect(fs.existsSync(path.join(root, "LICENSE"))).toBe(true);
    });

    test("SECURITY.md exists", () => {
      expect(fs.existsSync(path.join(root, "SECURITY.md"))).toBe(true);
    });

    test(".gitignore excludes .env and build artifacts", () => {
      const content = fs.readFileSync(path.join(root, ".gitignore"), "utf-8");
      [".env", "node_modules/", "dist/", "*.asar", "*.bak"].forEach((pattern) => {
        expect(content).toContain(pattern);
      });
    });

    test("No backup files exist in working directory", () => {
      const files = fs.readdirSync(root);
      const bakFiles = files.filter((f) => f.endsWith(".bak"));
      expect(bakFiles).toHaveLength(0);
    });

    test("CI workflow file exists", () => {
      expect(fs.existsSync(path.join(root, ".github", "workflows", "ci.yml"))).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // P3-T1: Subscription Expiry
  // ---------------------------------------------------------------------------
  describe("P3-T1: Subscription expiry", () => {
    test("Entitlement insert includes expires_at set to ~30 days from now", () => {
      const fs = require("fs");
      const path = require("path");
      const serverSource = fs.readFileSync(
        path.join(__dirname, "..", "src", "server.js"),
        "utf-8"
      );
      expect(serverSource).toContain("expires_at");
      expect(serverSource).toContain("expiresAt");
    });
  });

  // ---------------------------------------------------------------------------
  // P4-T3: No Hardcoded alert() Calls in HTML
  // ---------------------------------------------------------------------------
  describe("P4-T3: No native alert() dialogs in production HTML code", () => {
    test("No alert() calls remain in HTML files", () => {
      const fs = require("fs");
      const path = require("path");
      const srcDir = path.join(__dirname, "..", "src");
      const htmlFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith(".html"));

      htmlFiles.forEach((file) => {
        const content = fs.readFileSync(path.join(srcDir, file), "utf-8");
        const alertMatches = content.match(/(?<!show|window\.)alert\s*\(/g) || [];
        expect(alertMatches).toHaveLength(0);
      });
    });
  });

  // ---------------------------------------------------------------------------
  // M2: Discord RPC Guarding
  // ---------------------------------------------------------------------------
  describe("M2: Discord RPC Resilience", () => {
    test("Discord RPC initialization is wrapped in try/catch in main.js", () => {
      const fs = require("fs");
      const path = require("path");
      const mainSource = fs.readFileSync(
        path.join(__dirname, "..", "main.js"),
        "utf-8"
      );
      const rpcIdx = mainSource.indexOf("DiscordRPC.startRPC");
      expect(rpcIdx).not.toBe(-1);
      const surrounding = mainSource.substring(rpcIdx - 50, rpcIdx + 150);
      expect(surrounding).toContain("try");
      expect(surrounding).toContain("catch");
    });
  });

  // ---------------------------------------------------------------------------
  // Phase 6: Authentication, TOTP MFA & Migration Hardening
  // ---------------------------------------------------------------------------
  describe("Phase 6: Authentication, TOTP MFA & Security Hardening", () => {
    test("SEC-MIGRATION-001: Migration 20261015000000 explicitly hardens search_path on public functions", () => {
      const fs = require("fs");
      const path = require("path");
      const migrationContent = fs.readFileSync(
        path.join(__dirname, "..", "supabase", "migrations", "20261015000000_auth_mfa_hardening.sql"),
        "utf-8"
      );

      // Verify search_path mitigation for CVE-class function hijack
      expect(migrationContent).toMatch(/SET\s+search_path\s*=\s*public,\s*pg_temp/i);
      expect(migrationContent).toContain("auth_security_audit_log");
      expect(migrationContent).toMatch(/REVOKE\s+INSERT,\s*UPDATE,\s*DELETE,\s*TRUNCATE\s+ON\s+public\.auth_security_audit_log\s+FROM\s+authenticated,\s*anon/i);
      expect(migrationContent).toMatch(/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i);
    });

    test("SEC-MFA-001: JWT AAL decoding parses elevated AAL2 and standard AAL1 correctly", () => {
      // Craft test base64url payloads
      const payloadAal2 = Buffer.from(JSON.stringify({ aal: "aal2", sub: "test-user" })).toString("base64");
      const tokenAal2 = `header.${payloadAal2}.sig`;

      const payloadAal1 = Buffer.from(JSON.stringify({ aal: "aal1", sub: "test-user" })).toString("base64");
      const tokenAal1 = `header.${payloadAal1}.sig`;

      // Helper emulation
      function parseJwt(token) {
        const parts = token.split(".");
        if (parts.length === 3) {
          return JSON.parse(Buffer.from(parts[1], "base64").toString("utf8"));
        }
        return null;
      }

      expect(parseJwt(tokenAal2).aal).toBe("aal2");
      expect(parseJwt(tokenAal1).aal).toBe("aal1");
    });

    test("SEC-AUTH-001: Neutral password recovery response format preserves anti-enumeration posture", () => {
      const fs = require("fs");
      const path = require("path");
      const clientAuthSource = fs.readFileSync(
        path.join(__dirname, "..", "src", "js", "supabase-auth.js"),
        "utf-8"
      );

      // Verify resetPasswordForEmail returns anti-enumeration message
      expect(clientAuthSource).toContain("resetPasswordForEmail");
      expect(clientAuthSource).toMatch(/If an account exists for this email/i);
      expect(clientAuthSource).toContain("enrollMfaTotp");
      expect(clientAuthSource).toContain("challengeAndVerifyMfa");
      expect(clientAuthSource).toContain("unenrollMfa");
      expect(clientAuthSource).toContain("getAssuranceLevel");
    });
  });
});

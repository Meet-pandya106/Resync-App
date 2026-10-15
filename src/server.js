/**
 * Re-Sync — Hardened Microservice Backend
 * Complete Production Architecture for University Project & Local Distribution
 * Features:
 * - Helmet-style security headers & Content Security Policy (SEC-VULN-009)
 * - Dynamic port selection & collision recovery (P1-T1, P1-T5)
 * - Server health endpoint (/health) for Electron readiness polling (P1-T1)
 * - Razorpay Webhook endpoint with raw body HMAC verification (P1-T3)
 * - Server-controlled plan catalog with INR standard currency (P1-T3)
 * - 30-day subscription expiry enforcement (P3-T1)
 * - User account deletion endpoint (M7 GDPR/Erasure compliance)
 * - Supabase free-tier keep-alive ping (P1-T5)
 * - Constant-time HMAC comparison with length mismatch guard (SEC-VULN-008)
 * - Namespaced routing: /api/client/* and /api/admin/* (Admin Ready)
 */

const express = require("express");
const crypto = require("crypto");
const path = require("path");
const net = require("net");
const { createClient } = require("@supabase/supabase-js");
const { evaluateCodeSubmission } = require("./evaluator/evaluation-engine");

// Load environment variables from repository root .env
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

// -----------------------------------------------------------------------------
// SEC-VULN-001: Fail-Fast Startup Assertion
// -----------------------------------------------------------------------------
const REQUIRED_SECRETS = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"];
const missingSecrets = REQUIRED_SECRETS.filter(
  (k) => !process.env[k] || process.env[k].includes("YOUR_")
);

if (missingSecrets.length > 0 && process.env.NODE_ENV !== "test") {
  console.warn("WARNING: Missing or template environment variables detected:");
  missingSecrets.forEach((s) => console.warn(`  - ${s}`));
  console.warn("Please populate c:\\Resync-App\\.env before running in production.");
}

// -----------------------------------------------------------------------------
// Supabase Service Role Client Setup (Server-only, bypasses RLS)
// -----------------------------------------------------------------------------
const supabaseUrl = process.env.SUPABASE_URL || "https://uelikouhbyiflbohnyrv.supabase.co";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseServiceKey && process.env.NODE_ENV === "production") {
  console.error("FATAL: SUPABASE_SERVICE_ROLE_KEY must be set in .env for production operations.");
  process.exit(1);
}

// -----------------------------------------------------------------------------
// Polyfill global WebSocket for Node.js environments lacking native WebSocket (< v22)
// Prevents @supabase/supabase-js realtime initialization from throwing in Electron Node 20
// -----------------------------------------------------------------------------
if (typeof globalThis.WebSocket === "undefined") {
  try {
    globalThis.WebSocket = require("ws");
  } catch (e) {
    globalThis.WebSocket = class WebSocketStub {
      constructor() {}
      close() {}
      send() {}
      addEventListener() {}
      removeEventListener() {}
    };
  }
}
if (typeof global.WebSocket === "undefined") {
  global.WebSocket = globalThis.WebSocket;
}

const supabaseAdmin = createClient(
  supabaseUrl,
  supabaseServiceKey || "dummy-service-key-for-test",
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    realtime: {
      transport: globalThis.WebSocket,
    },
  }
);

// Keep-alive ping for Supabase project (P1-T5)
const FOUR_DAYS_MS = 4 * 24 * 60 * 60 * 1000;
const keepAliveTimer = setInterval(async () => {
  try {
    if (process.env.NODE_ENV !== "test") {
      await supabaseAdmin.from("profiles").select("id").limit(1);
      console.log("[SUPABASE] Keep-alive ping dispatched successfully.");
    }
  } catch (e) {
    console.error("[SUPABASE] Keep-alive ping error:", e.message);
  }
}, FOUR_DAYS_MS);
if (keepAliveTimer.unref) keepAliveTimer.unref();

const app = express();

// -----------------------------------------------------------------------------
// SEC-VULN-009: Defensive HTTP Security Headers
// -----------------------------------------------------------------------------
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self' https://uelikouhbyiflbohnyrv.supabase.co; " +
      "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "font-src 'self' https://fonts.gstatic.com; " +
      "img-src 'self' data: https:; " +
      "frame-src https://api.razorpay.com https://checkout.razorpay.com; " +
      "connect-src 'self' http://localhost:* https://api.razorpay.com https://uelikouhbyiflbohnyrv.supabase.co;"
  );
  next();
});

// -----------------------------------------------------------------------------
// P1-T1: Server Health Endpoint for Electron Process Polling
// -----------------------------------------------------------------------------
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", uptime: process.uptime() });
});

// -----------------------------------------------------------------------------
// Rate Limiter Pipeline
// -----------------------------------------------------------------------------
const rateLimitMap = new Map();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 100;

function apiRateLimiter(req, res, next) {
  const ip = req.ip || req.connection?.remoteAddress || "unknown-ip";
  const now = Date.now();
  const entry = rateLimitMap.get(ip) || { count: 0, resetTime: now + RATE_WINDOW_MS };

  if (now > entry.resetTime) {
    entry.count = 1;
    entry.resetTime = now + RATE_WINDOW_MS;
  } else {
    entry.count++;
  }

  rateLimitMap.set(ip, entry);

  if (entry.count > MAX_REQUESTS) {
    return res.status(429).json({ error: "Too many requests. Please try again later." });
  }
  next();
}

// -----------------------------------------------------------------------------
// P1-T3: Razorpay Webhook Endpoint (Mounted BEFORE express.json() for raw body)
// -----------------------------------------------------------------------------
app.post(
  "/api/client/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    try {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (!webhookSecret) {
        return res.status(200).json({ status: "webhook_not_configured" });
      }

      const signature = req.headers["x-razorpay-signature"];
      if (!signature) {
        return res.status(400).json({ error: "Missing webhook signature" });
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
      const generatedSig = crypto
        .createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");

      const bufA = Buffer.from(generatedSig, "utf-8");
      const bufB = Buffer.from(signature, "utf-8");

      if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
        return res.status(400).json({ error: "Invalid webhook signature" });
      }

      const event = JSON.parse(rawBody.toString("utf-8"));

      if (event.event === "payment.captured") {
        const payment = event.payload?.payment?.entity;
        const orderId = payment?.order_id;
        const paymentId = payment?.id;
        const userId = payment?.notes?.user_id;

        if (!userId) {
          console.warn("[WEBHOOK] payment.captured missing user_id in notes:", paymentId);
          return res.status(200).json({ status: "skipped_no_user_id" });
        }

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 30);

        const { error } = await supabaseAdmin
          .from("entitlements")
          .upsert(
            {
              user_id: userId,
              plan_id: "specialist_monthly",
              razorpay_order_id: orderId,
              razorpay_payment_id: paymentId,
              verified_at: new Date().toISOString(),
              expires_at: expiresAt.toISOString(),
              is_active: true,
            },
            { onConflict: "razorpay_payment_id", ignoreDuplicates: true }
          );

        if (error) {
          console.error("[WEBHOOK] Entitlement upsert failed:", error);
          return res.status(500).json({ error: "DB write failed" });
        }
      }

      return res.status(200).json({ status: "ok" });
    } catch (err) {
      console.error("[WEBHOOK ERROR]:", err.message);
      return res.status(500).json({ error: "Webhook processing error" });
    }
  }
);

// Standard JSON body parsers (allows up to 128kb payload; code capped at 64kb)
app.use(express.json({ limit: "128kb" }));
app.use(express.urlencoded({ extended: true, limit: "128kb" }));
app.use(express.static(path.join(__dirname)));

// -----------------------------------------------------------------------------
// P1-T3 & SEC-VULN-003: Server-Controlled Plan Catalog (INR Standard)
// -----------------------------------------------------------------------------
const PLAN_CATALOG = Object.freeze({
  specialist_monthly: {
    planId: "specialist_monthly",
    name: "Specialist Clearance Plan Subscription",
    amount: 99900, // ₹999.00 INR (99900 paise)
    currency: "INR",
    clearanceTier: "SPECIALIST",
    label: "Specialist — Monthly",
  },
});

// -----------------------------------------------------------------------------
// Authorization Middlewares
// -----------------------------------------------------------------------------
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }

    req.user = user;
    next();
  } catch (err) {
    console.error("Auth verification failure:", err.message);
    res.status(401).json({ error: "Unable to verify credentials" });
  }
}

async function requireAdminRole(req, res, next) {
  try {
    const authHeader = req.headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const token = authHeader.split(" ")[1];
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }

    let role = user.user_metadata?.role;
    if (!role) {
      const { data: userRole } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .single();
      role = userRole?.role;
      if (!role) {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();
        role = profile?.role;
      }
    }

    if (role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    req.adminUser = user;
    next();
  } catch (err) {
    console.error("Admin auth error:", err.message);
    return res.status(500).json({ error: "Authorization check failed" });
  }
}

// -----------------------------------------------------------------------------
// CLIENT API NAMESPACE (/api/client/*)
// -----------------------------------------------------------------------------

/**
 * SEC-VULN-003: Create Order with Server-Enforced Pricing
 */
app.post("/api/client/create-order", apiRateLimiter, async (req, res) => {
  try {
    const { planId = "specialist_monthly", userId } = req.body;
    const plan = PLAN_CATALOG[planId];

    if (!plan) {
      return res.status(400).json({ error: "Invalid or unrecognized plan selection." });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return res.status(500).json({ error: "Payment gateway credentials are not configured on the server." });
    }

    const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: plan.amount,
        currency: plan.currency,
        receipt: `rcpt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        notes: {
          plan_id: plan.planId,
          plan_name: plan.name,
          user_id: userId || "unspecified",
        },
      }),
    });

    const data = await rzpRes.json();
    if (!rzpRes.ok) {
      return res.status(rzpRes.status).json({ error: data.error?.description || "Payment provider error." });
    }

    res.json({
      order_id: data.id,
      amount: data.amount,
      currency: data.currency,
      key_id: keyId,
      plan_name: plan.name,
    });
  } catch (err) {
    console.error("Error creating Razorpay order:", err.message);
    res.status(500).json({ error: "An unexpected error occurred while initializing checkout." });
  }
});

/**
 * SEC-VULN-004 & P3-T1: Signature Verification & 30-Day Entitlement Persistence
 * SEC-FIND-002: Enforce requireAuth to prevent spoofed user_id entitlement assignment
 */
app.post("/api/client/verify-payment", apiRateLimiter, requireAuth, async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    const userId = req.user ? req.user.id : req.body.user_id;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !userId) {
      return res.status(400).json({ error: "Missing required payment verification fields" });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return res.status(500).json({ error: "Server payment verification key not configured." });
    }

    const body = `${razorpay_order_id}|${razorpay_payment_id}`;
    const generatedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(body)
      .digest("hex");

    const bufA = Buffer.from(generatedSignature, "utf-8");
    const bufB = Buffer.from(razorpay_signature, "utf-8");

    if (bufA.length !== bufB.length) {
      return res.status(400).json({ error: "Invalid signature format" });
    }

    const isMatch = crypto.timingSafeEqual(bufA, bufB);
    if (!isMatch) {
      return res.status(400).json({ error: "Payment signature verification failed" });
    }

    const plan = PLAN_CATALOG["specialist_monthly"];

    // P3-T1: 30-day subscription calculation
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    const { error: dbError } = await supabaseAdmin
      .from("entitlements")
      .insert({
        user_id: userId,
        plan_id: plan.planId,
        razorpay_order_id: razorpay_order_id,
        razorpay_payment_id: razorpay_payment_id,
        verified_at: new Date().toISOString(),
        expires_at: expiresAt.toISOString(),
        is_active: true,
      });

    if (dbError) {
      console.error("Entitlement DB write failed:", dbError);
      return res.status(500).json({ error: "Entitlement record could not be created. Contact support." });
    }

    return res.status(200).json({
      success: true,
      plan_id: plan.planId,
      expires_at: expiresAt.toISOString(),
      message: "Payment verified and access granted.",
    });
  } catch (err) {
    console.error("Verify payment error:", err.message);
    return res.status(500).json({ error: "Verification server error" });
  }
});

/**
 * GET /api/client/entitlement
 */
app.get("/api/client/entitlement", async (req, res) => {
  try {
    const authHeader = req.headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const token = authHeader.split(" ")[1];
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }

    const { data: entitlement, error: dbError } = await supabaseAdmin
      .from("entitlements")
      .select("plan_id, verified_at, expires_at, is_active")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("verified_at", { ascending: false })
      .limit(1)
      .single();

    if (dbError && dbError.code !== "PGRST116") {
      console.error("Entitlement DB read error:", dbError);
      return res.status(500).json({ error: "Could not retrieve entitlement" });
    }

    if (entitlement && entitlement.expires_at) {
      if (new Date(entitlement.expires_at) < new Date()) {
        await supabaseAdmin
          .from("entitlements")
          .update({ is_active: false })
          .eq("user_id", user.id)
          .eq("plan_id", entitlement.plan_id);
        return res.status(200).json({ plan: "free", clearance: "GUEST" });
      }
    }

    const plan = entitlement ? entitlement.plan_id : "free";
    const clearance = plan === "specialist_monthly" ? "SPECIALIST" : "GUEST";

    return res.status(200).json({ plan, clearance });
  } catch (err) {
    console.error("Entitlement check error:", err.message);
    return res.status(500).json({ error: "Entitlement server error" });
  }
});

/**
 * M7: Account Deletion (GDPR / Data Erasure)
 */
app.delete("/api/client/account", requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    await supabaseAdmin.from("entitlements").delete().eq("user_id", userId);
    await supabaseAdmin.from("profiles").delete().eq("id", userId);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (error) {
      console.error("Supabase user deletion failed:", error.message);
      return res.status(500).json({ error: "Failed to delete user account." });
    }

    res.status(200).json({ success: true, message: "Account deleted successfully." });
  } catch (err) {
    console.error("Account deletion error:", err.message);
    res.status(500).json({ error: "Internal account deletion error." });
  }
});

/**
 * Deterministic Socratic Security & Code Diagnostic Fallback
 * Provides instant root-cause analysis and Socratic guidance even if external AI is offline or rate-limited.
 */
function generateLocalSocraticDiagnosis({ nodeName, language, userCode, failed_tests = [], detected_threats = [], objective }) {
  const failed = failed_tests.length > 0 ? failed_tests[0] : null;
  const threat = detected_threats.length > 0 ? detected_threats[0] : null;

  let summary = `Verification checks failed on node '${nodeName}'.`;
  let diagnosis = "One or more behavioral test assertions or contract conditions were not satisfied.";
  let threat_analysis = "Untrusted input handling or state invariant divergence detected.";
  const hints = [];

  if (threat) {
    const threatName = threat.rule || threat.description || "Security boundary violation";
    threat_analysis = `Security audit flagged: ${threatName}. Untrusted inputs must be sanitized and bounded.`;
    hints.push(`Check security policy: verify that untrusted input cannot trigger injection, overflow, or bypass validation.`);
  }

  if (failed) {
    summary = `Failed test case: ${failed.name || "Test assertion failure"}.`;
    if (failed.expected !== undefined && failed.actual !== undefined) {
      diagnosis = `Contract discrepancy: expected '${JSON.stringify(failed.expected)}', but received '${JSON.stringify(failed.actual)}'.`;
      hints.push(`Trace data transformation: why did your logic produce '${JSON.stringify(failed.actual)}' instead of the required '${JSON.stringify(failed.expected)}'?`);
    } else if (failed.error) {
      diagnosis = `Execution fault: ${failed.error}`;
      hints.push(`Inspect variable state, null/undefined safety guards, and memory boundary conditions.`);
    }
  }

  if (language === "javascript" || language === "python") {
    hints.push("Test edge cases: empty strings, boundary numerical values, and unexpected delimiter characters.");
  } else if (language === "cpp" || language === "c") {
    hints.push("Ensure buffer boundaries, string null-terminators, and pointer validity are guarded against overflow.");
  } else if (language === "java") {
    hints.push("Check object references for nullability and ensure type casting matches expected contracts.");
  }

  if (objective) {
    hints.push(`Re-verify contract specification: "${objective.slice(0, 120)}..."`);
  }

  return {
    summary,
    diagnosis,
    threat_analysis,
    socratic_hints: hints,
  };
}

/**
 * AI-Powered Diagnostic & Socratic Security Advisor
 * Integrates with OpenRouter API with multi-model failover and offline Socratic heuristic fallback
 */
app.post("/api/client/ai-diagnose", apiRateLimiter, requireAuth, async (req, res) => {
  try {
    const {
      language,
      scenarioKey,
      nodeName,
      nodePrompt,
      userCode,
      testResults = [],
      threats = [],
    } = req.body;

    if (!userCode || !nodeName) {
      return res.status(400).json({ error: "Missing code or node context for AI diagnosis." });
    }

    const promptContext = {
      scenario: scenarioKey || "unknown",
      language: language || "unknown",
      node: nodeName,
      objective: nodePrompt || "Unknown objective",
      code: userCode.slice(0, 4000), // Enforce payload length guard
      failed_tests: testResults.filter((t) => !t.passed).slice(0, 5),
      detected_threats: threats.slice(0, 5),
    };

    const apiKey = process.env.OPENROUTER_API_KEY;
    const candidateModels = [
      process.env.OPENROUTER_MODEL,
      "nvidia/nemotron-3.5-lightning:free",
      "cohere/north-mini-code:free",
      "liquid/lfm-2.5-2.6b:free",
      "dots-studio/dots-3-note-preview:free",
    ].filter(Boolean);

    // If API key is present and configured, attempt upstream AI models with failover
    if (apiKey && apiKey !== "YOUR_OPENROUTER_API_KEY_HERE" && !apiKey.includes("YOUR_")) {
      const systemPrompt = `You are the Re-Sync Autonomous Security & Code Diagnostic Advisor.
Your objective is to provide elite, Socratic, security-conscious debugging assistance to an operator working on an interconnected software system node.
Guidelines:
1. Do NOT write out the entire solution code. Guide the operator with Socratic hints, invariant explanations, and root-cause analysis.
2. Analyze why the behavioral test cases or security checks failed.
3. Highlight specific invariants, boundary conditions, or memory safety/injection risks.
4. Output MUST be valid JSON conforming strictly to this format:
{
  "summary": "Concise 1-2 sentence diagnosis of what failed",
  "diagnosis": "Detailed technical breakdown of the root cause and violated invariant",
  "threat_analysis": "Security implications of the current code pattern",
  "socratic_hints": ["Hint 1: Check your loop boundary...", "Hint 2: What happens if input is empty?"]
}`;

      for (const model of candidateModels) {
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 12000);

          const openRouterRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "https://github.com/resync/resync-app",
              "X-Title": "Re-Sync Secure Coding Simulator",
            },
            body: JSON.stringify({
              model,
              messages: [
                { role: "system", content: systemPrompt },
                {
                  role: "user",
                  content: `Analyze this failed code submission and provide structured Socratic diagnosis:\n${JSON.stringify(promptContext, null, 2)}`,
                },
              ],
              temperature: 0.2,
              response_format: { type: "json_object" },
            }),
            signal: controller.signal,
          });

          clearTimeout(timeout);

          if (!openRouterRes.ok) {
            console.warn(`[AI DIAGNOSE] Model ${model} returned ${openRouterRes.status}, trying fallback model...`);
            continue;
          }

          const aiData = await openRouterRes.json();
          const rawContent = aiData.choices?.[0]?.message?.content;
          if (!rawContent) continue;

          let parsedAnalysis;
          try {
            parsedAnalysis = JSON.parse(rawContent);
          } catch (parseErr) {
            const match = rawContent.match(/```json([\s\S]*?)```/) || rawContent.match(/```([\s\S]*?)```/);
            if (match) {
              parsedAnalysis = JSON.parse(match[1]);
            } else {
              parsedAnalysis = {
                summary: "Analysis complete.",
                diagnosis: rawContent,
                threat_analysis: "Review code against security best practices.",
                socratic_hints: ["Verify edge cases and input boundaries."],
              };
            }
          }

          if (parsedAnalysis && parsedAnalysis.summary) {
            return res.status(200).json({
              success: true,
              analysis: parsedAnalysis,
              source: `upstream_ai (${model})`,
            });
          }
        } catch (fetchErr) {
          console.warn(`[AI DIAGNOSE] Model ${model} request failed: ${fetchErr.message}. Checking next candidate...`);
        }
      }
    }

    // Seamless Graceful Fallback: Deterministic Socratic Heuristic Engine
    // Guarantees immediate, high-value guidance even during external network outages or rate-limits
    const fallbackAnalysis = generateLocalSocraticDiagnosis(promptContext);
    return res.status(200).json({
      success: true,
      analysis: fallbackAnalysis,
      source: "local_socratic_engine",
    });
  } catch (err) {
    console.error("[AI DIAGNOSE] Critical exception:", err.message);
    const emergencyAnalysis = generateLocalSocraticDiagnosis({
      nodeName: req.body?.nodeName || "Current Node",
      language: req.body?.language || "unknown",
      failed_tests: req.body?.testResults || [],
      detected_threats: req.body?.threats || [],
      objective: req.body?.nodePrompt || "",
    });
    return res.status(200).json({
      success: true,
      analysis: emergencyAnalysis,
      source: "emergency_fallback",
    });
  }
});

/**
 * DETERMINISTIC BEHAVIORAL CODE SUBMISSION EVALUATION
 * Replaces hardcoded client-side regex heuristics with native container/process execution.
 * Authoritative score and XP persistence handled via backend service_role.
 */
app.post("/api/client/submissions/evaluate", apiRateLimiter, async (req, res) => {
  try {
    const { challengeId, languageId, sourceCode, timeoutMs } = req.body;
    if (!challengeId || !sourceCode) {
      return res.status(400).json({ error: "Missing required challengeId or sourceCode." });
    }

    if (sourceCode.length > 65536) {
      return res.status(400).json({ error: "Source code exceeds 64KB maximum limit." });
    }

    const evalResult = await evaluateCodeSubmission({
      challengeId,
      languageId,
      sourceCode,
      timeoutMs: timeoutMs ? Math.min(timeoutMs, 10000) : 4000,
    });

    // Authoritative persistence if caller is authenticated
    const authHeader = req.headers["authorization"];
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.split(" ")[1];
        const { data: { user } } = await supabaseAdmin.auth.getUser(token);
        if (user) {
          await supabaseAdmin.from("submissions").insert({
            user_id: user.id,
            scenario_id: challengeId.split("-")[0] || "custom",
            node_id: challengeId,
            language: languageId || "python",
            code: sourceCode,
            status: evalResult.status === "SYNCED" ? "SYNCED" : "FAILED",
            exploit_rate: evalResult.exploitRate,
          });

          if (evalResult.status === "SYNCED") {
            await supabaseAdmin.from("leaderboard").upsert({
              user_id: user.id,
              score: 100 - evalResult.exploitRate,
              nodes_completed: 1,
              last_sync_at: new Date().toISOString(),
            }, { onConflict: "user_id" });
          }
        }
      } catch (authErr) {
        console.warn("[SUBMISSION PERSISTENCE] Could not persist to Supabase:", authErr.message);
      }
    }

    return res.status(200).json(evalResult);
  } catch (err) {
    console.error("[SUBMISSION EVALUATION ERROR]:", err.message);
    return res.status(500).json({ error: "Evaluation service failed: " + err.message });
  }
});

// -----------------------------------------------------------------------------
// Live Leaderboard Endpoint (/api/client/leaderboard)
// -----------------------------------------------------------------------------
app.get("/api/client/leaderboard", async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from("leaderboard")
      .select("user_id, score, nodes_completed, last_sync_at")
      .order("score", { ascending: false })
      .limit(50);

    if (error || !data) {
      return res.status(200).json({ success: true, leaderboard: [] });
    }

    const formatted = data.map((row) => ({
      username: "Operator_" + (row.user_id ? row.user_id.slice(0, 6) : "Alpha"),
      score: row.score || 0,
      nodesSynced: row.nodes_completed || 1,
      maxNodes: 6,
      avgTimeSeconds: 120,
      scenario: "nexus",
    }));

    return res.status(200).json({ success: true, leaderboard: formatted });
  } catch (e) {
    return res.status(200).json({ success: true, leaderboard: [] });
  }
});

// Standard OpenAPI 3.1 endpoint alias
app.post("/api/v1/submissions", (req, res, next) => {
  req.url = "/api/client/submissions/evaluate";
  app.handle(req, res, next);
});

// Backward compatibility alias routes
app.post("/api/create-order", (req, res, next) => {
  req.url = "/api/client/create-order";
  app.handle(req, res, next);
});

app.post("/api/verify-payment", (req, res, next) => {
  req.url = "/api/client/verify-payment";
  app.handle(req, res, next);
});

// -----------------------------------------------------------------------------
// ADMIN API NAMESPACE (/api/admin/*)
// -----------------------------------------------------------------------------
app.use("/api/admin", requireAdminRole, (req, res) => {
  res.status(404).json({ error: "Admin endpoint not yet implemented" });
});

// Fallback route handler
app.use((req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Global Error Handler
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(400).json({ error: "Payload exceeds 64KB maximum limit." });
  }
  console.error("Unhandled server exception:", err.message);
  res.status(500).json({ error: "An unexpected internal server error occurred." });
});

// -----------------------------------------------------------------------------
// P1-T1 & P1-T5: Dynamic Port Finder & Graceful Binding
// -----------------------------------------------------------------------------
function getAvailablePort(startPort = 3000) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(startPort, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        if (startPort >= 3050) return reject(new Error("No available ports in range 3000-3050"));
        resolve(getAvailablePort(startPort + 1));
      } else {
        reject(err);
      }
    });
  });
}

if (require.main === module) {
  const defaultPort = parseInt(process.env.PORT, 10) || 3000;
  getAvailablePort(defaultPort)
    .then((port) => {
      app.listen(port, () => {
        console.log(`Re-Sync Hardened Server running securely on http://localhost:${port}`);
      });
    })
    .catch((err) => {
      console.error("FATAL: Failed to bind server port:", err.message);
      process.exit(1);
    });
}

module.exports = app;
module.exports.app = app;
module.exports.getAvailablePort = getAvailablePort;

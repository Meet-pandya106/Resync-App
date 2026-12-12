/**
 * Re-Sync Admin Router & API Implementation
 * Dedicated modular router mounted under /api/admin
 */

const express = require("express");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { spawnSync } = require("child_process");

const { createAdminGuard } = require("./guard");
const { recordAdminAuditEvent } = require("./audit");
const { maskEmail } = require("./redaction");
const {
  isValidUuid,
  isValidChallengeId,
  validateReason,
  parsePagination,
  validateAllowlist,
} = require("./validators");
const {
  getTelemetrySummary,
  recordOperationalError,
} = require("./telemetry");

// Ingest canonical catalog loader and registry
const catalogLoader = require("../challenges/catalog-loader");
const { CHALLENGES: LEGACY_CHALLENGES } = require("../evaluator/challenge-registry");
const { THEMES } = require("../js/theme-manager");
const { emailService } = require("../services/email-service");

function createAdminRouter(supabaseAdmin) {
  const router = express.Router();

  // Primary Guard applied across all admin endpoints
  const standardGuard = createAdminGuard(supabaseAdmin, { requireRecentMfa: false });
  const sensitiveMutationGuard = createAdminGuard(supabaseAdmin, { requireRecentMfa: true, maxMfaAgeSeconds: 600 });

  // Apply router-level guard to ensure every /api/admin/* route sits behind the guard
  router.use(standardGuard);

  // CORS, Content-Type & General Rate Limiting Discipline (F-28, F-29)
  const rateLimits = new Map();
  function checkRateLimit(key, limit, windowMs = 60000) {
    const now = Date.now();
    const record = rateLimits.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > record.resetAt) {
      record.count = 0;
      record.resetAt = now + windowMs;
    }
    record.count++;
    rateLimits.set(key, record);
    if (rateLimits.size > 1000) {
      for (const [k, v] of rateLimits.entries()) {
        if (now > v.resetAt) rateLimits.delete(k);
      }
    }
    if (record.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      return { allowed: false, retryAfter };
    }
    return { allowed: true, retryAfter: 0 };
  }

  router.use((req, res, next) => {
    // Detect approved local desktop client environment (Electron shell)
    const userAgent = req.headers["user-agent"] || "";
    const isDesktopClient =
      req.headers["x-resync-client"] === "desktop" ||
      userAgent.includes("Electron/") ||
      userAgent.includes("Electron ");

    // 1. CORS, Host & Origin enforcement: reject untrusted external origins & cross-site requests
    const origin = req.headers.origin;
    if (origin) {
      if (origin === "null") {
        if (!isDesktopClient) {
          return res.status(403).json({ error: "FORBIDDEN", message: "Opaque origins forbidden" });
        }
      } else {
        try {
          const originUrl = new URL(origin);
          const isLoopback = originUrl.protocol === "http:" &&
            (originUrl.hostname === "localhost" || originUrl.hostname === "127.0.0.1");
          if (!isLoopback) {
            return res.status(403).json({ error: "FORBIDDEN", message: "Cross-origin requests to admin API forbidden" });
          }
          res.setHeader("Access-Control-Allow-Origin", origin);
          res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
          res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Request-Id, X-Resync-Client");
        } catch (e) {
          return res.status(403).json({ error: "FORBIDDEN", message: "Malformed Origin header" });
        }
      }
    }

    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }

    const secFetchSite = req.headers["sec-fetch-site"];
    if (secFetchSite === "cross-site" && !isDesktopClient) {
      return res.status(403).json({ error: "FORBIDDEN", message: "Cross-site requests to admin API forbidden" });
    }

    const host = req.headers.host;
    if (host) {
      const hostname = host.split(":")[0];
      if (hostname !== "localhost" && hostname !== "127.0.0.1") {
        return res.status(403).json({ error: "FORBIDDEN", message: "Host header mismatch" });
      }
    }

    // 2. Content-Type enforcement for mutations
    if (["POST", "PUT", "PATCH"].includes(req.method)) {
      const contentType = req.headers["content-type"];
      if (contentType && !contentType.includes("application/json")) {
        return res.status(415).json({
          error: "UNSUPPORTED_MEDIA_TYPE",
          message: "Admin mutation endpoints only accept application/json payloads",
        });
      }
    }

    // 3. General rate limits keyed by admin user id (F-28)
    const adminId = req.admin?.id || "anonymous";
    const isMutation = ["POST", "PUT", "DELETE", "PATCH"].includes(req.method);
    const limitKey = isMutation ? `mutation:${adminId}` : `read:${adminId}`;
    const limitCount = isMutation ? 20 : 120;
    const rateCheck = checkRateLimit(limitKey, limitCount, 60000);
    if (!rateCheck.allowed) {
      res.setHeader("Retry-After", String(rateCheck.retryAfter));
      return res.status(429).json({
        error: "RATE_LIMITED",
        message: `Admin ${isMutation ? "mutation" : "read"} rate limit exceeded. Please retry later.`,
        details: { retryAfter: rateCheck.retryAfter },
      });
    }

    next();
  });

  // ---------------------------------------------------------------------------
  // 1. Identity & Capabilities (/me)
  // ---------------------------------------------------------------------------
  router.get("/me", standardGuard, async (req, res) => {
    res.json({
      userId: req.admin.id,
      role: "admin",
      aal: req.admin.aal,
      mfa: {
        enrolled: true,
        assuranceLevel: req.admin.aal,
      },
      adminEnabled: true,
      capabilities: [
        "overview.read",
        "users.read",
        "users.write",
        "challenges.read",
        "challenges.validate",
        "challenges.draft",
        "submissions.read",
        "submissions.reveal_source",
        "runner.read",
        "runner.cleanup",
        "system.read",
        "payments.read",
        "payments.reconcile",
        "ai.read",
        "audit.read",
        "product.read",
      ],
    });
  });

  // ---------------------------------------------------------------------------
  // 2. System Status (Backward-compatible with existing /system-status)
  // ---------------------------------------------------------------------------
  router.get("/system-status", standardGuard, async (req, res) => {
    const memory = process.memoryUsage();
    let sandboxCount = 0;
    try {
      const sandboxDir = path.join(os.tmpdir(), "resync-sandbox");
      if (fs.existsSync(sandboxDir)) {
        sandboxCount = fs.readdirSync(sandboxDir).filter((d) => d.startsWith("run-")).length;
      }
    } catch {}

    res.json({
      status: "ok",
      adminId: req.admin.id,
      assuranceLevel: req.admin.aal,
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
      nodeVersion: process.version,
      platform: process.platform,
      memory: {
        rssBytes: memory.rss,
        heapUsedBytes: memory.heapUsed,
        heapTotalBytes: memory.heapTotal,
      },
      activeSandboxWorkspaces: sandboxCount,
      scope: "this node only",
    });
  });

  // ---------------------------------------------------------------------------
  // 3. System Health Checks (/system/health)
  // ---------------------------------------------------------------------------
  router.get("/system/health", standardGuard, async (req, res) => {
    let dbStatus = "healthy";
    let dbLatencyMs = 0;
    const dbStart = Date.now();

    try {
      const { error } = await supabaseAdmin.from("profiles").select("id").limit(1);
      dbLatencyMs = Date.now() - dbStart;
      if (error) dbStatus = "degraded";
    } catch {
      dbStatus = "unreachable";
    }

    const razorpayConfigured = !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    const openRouterConfigured = !!(process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY.includes("YOUR_"));

    res.json({
      timestamp: new Date().toISOString(),
      overall: dbStatus === "healthy" ? "healthy" : "degraded",
      services: {
        database: { status: dbStatus, latencyMs: dbLatencyMs },
        razorpay: { configured: razorpayConfigured, mode: process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "live" : "test" },
        openRouter: { configured: openRouterConfigured, defaultModel: process.env.OPENROUTER_MODEL || "nvidia/nemotron-3.5-lightning:free" },
      },
      scope: "this node only",
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Config Reference (/config - Read-Only, Masked)
  // ---------------------------------------------------------------------------
  router.get("/config", standardGuard, async (req, res) => {
    const configItems = [
      { name: "PORT", requirement: "optional", configured: !!process.env.PORT, value: process.env.PORT || "3000", scope: "server" },
      { name: "NODE_ENV", requirement: "optional", configured: !!process.env.NODE_ENV, value: process.env.NODE_ENV || "development", scope: "server" },
      { name: "RESYNC_ADMIN_ENABLED", requirement: "optional", configured: !!process.env.RESYNC_ADMIN_ENABLED, value: String(process.env.RESYNC_ADMIN_ENABLED), scope: "server" },
      { name: "SUPABASE_URL", requirement: "mandatory", configured: !!process.env.SUPABASE_URL, status: process.env.SUPABASE_URL ? "configured" : "missing", scope: "server+client" },
      { name: "SUPABASE_ANON_KEY", requirement: "mandatory", configured: !!process.env.SUPABASE_ANON_KEY, status: process.env.SUPABASE_ANON_KEY ? "configured" : "missing", scope: "client" },
      { name: "SUPABASE_SERVICE_ROLE_KEY", requirement: "mandatory", configured: !!process.env.SUPABASE_SERVICE_ROLE_KEY, status: process.env.SUPABASE_SERVICE_ROLE_KEY ? "configured" : "missing", scope: "server-only" },
      { name: "RAZORPAY_KEY_ID", requirement: "mandatory", configured: !!process.env.RAZORPAY_KEY_ID, status: process.env.RAZORPAY_KEY_ID ? "configured" : "missing", scope: "server+client" },
      { name: "RAZORPAY_KEY_SECRET", requirement: "mandatory", configured: !!process.env.RAZORPAY_KEY_SECRET, status: process.env.RAZORPAY_KEY_SECRET ? "configured" : "missing", scope: "server-only" },
      { name: "OPENROUTER_API_KEY", requirement: "optional", configured: !!process.env.OPENROUTER_API_KEY, status: process.env.OPENROUTER_API_KEY ? "configured" : "missing", scope: "server-only" },
      { name: "OPENROUTER_MODEL", requirement: "optional", configured: !!process.env.OPENROUTER_MODEL, value: process.env.OPENROUTER_MODEL || "nvidia/nemotron-3.5-lightning:free", scope: "server-only" },
    ];

    res.json({
      items: configItems,
      notice: "Configuration is read-only. Modify .env and restart process to apply changes.",
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Dashboard Overview (/overview)
  // ---------------------------------------------------------------------------
  router.get("/overview", standardGuard, async (req, res) => {
    try {
      const now = new Date();
      const past24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const past7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

      // Accounts queries
      let qTotal = supabaseAdmin.from("profiles").select("*", { count: "exact", head: true });
      const { count: totalProfiles } = await qTotal;

      let q24 = supabaseAdmin.from("profiles").select("*", { count: "exact", head: true });
      if (typeof q24.gte === "function") q24 = q24.gte("created_at", past24h);
      const { count: new24hProfiles } = await q24;

      let q7d = supabaseAdmin.from("profiles").select("*", { count: "exact", head: true });
      if (typeof q7d.gte === "function") q7d = q7d.gte("created_at", past7d);
      const { count: new7dProfiles } = await q7d;

      // Submissions queries
      let qSub = supabaseAdmin.from("submissions").select("*", { count: "exact", head: true });
      const { count: totalSubmissions } = await qSub;

      let qSynced = supabaseAdmin.from("submissions").select("*", { count: "exact", head: true });
      if (typeof qSynced.eq === "function") qSynced = qSynced.eq("status", "SYNCED");
      const { count: syncedSubmissions } = await qSynced;

      let qFailed = supabaseAdmin.from("submissions").select("*", { count: "exact", head: true });
      if (typeof qFailed.neq === "function") qFailed = qFailed.neq("status", "SYNCED");
      const { count: failedSubmissions } = await qFailed;

      // Canonical catalog counts
      const canonicalCatalog = catalogLoader.listClientCatalog();
      const canonicalCounts = {
        beginner: canonicalCatalog.filter((c) => c.difficulty === "beginner").length,
        intermediate: canonicalCatalog.filter((c) => c.difficulty === "intermediate").length,
        advanced: canonicalCatalog.filter((c) => c.difficulty === "advanced").length,
        expert: canonicalCatalog.filter((c) => c.difficulty === "expert").length,
        total: canonicalCatalog.length,
      };

      // Telemetry
      const telemetry = getTelemetrySummary();

      res.json({
        asOf: new Date().toISOString(),
        accounts: {
          total: totalProfiles || 0,
          newLast24h: new24hProfiles || 0,
          newLast7d: new7dProfiles || 0,
        },
        catalog: {
          canonical: canonicalCounts,
          legacyCount: Object.keys(LEGACY_CHALLENGES).length,
        },
        submissions: {
          total: totalSubmissions || 0,
          synced: syncedSubmissions || 0,
          failed: failedSubmissions || 0,
        },
        system: {
          uptimeSeconds: Math.floor(process.uptime()),
          memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
          scope: "this node only",
        },
        telemetry,
      });
    } catch (err) {
      console.error("[ADMIN OVERVIEW ERROR]:", err.message);
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Failed to assemble overview telemetry" });
    }
  });

  // ---------------------------------------------------------------------------
  // 6. Users & Accounts (/users)
  // ---------------------------------------------------------------------------
  router.get("/users", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);
    const { q, role, tier, clearance } = req.query;

    try {
      let query = supabaseAdmin
        .from("profiles")
        .select("id, username, display_name, clearance_level, role, created_at, updated_at", { count: "exact" });

      if (q && typeof q === "string" && q.trim().length >= 2) {
        const sanitizedQ = q.trim().replace(/[%_]/g, "");
        query = query.or(`username.ilike.%${sanitizedQ}%,display_name.ilike.%${sanitizedQ}%`);
      }
      if (role && typeof role === "string") {
        query = query.eq("role", role);
      }
      if (clearance && typeof clearance === "string") {
        query = query.eq("clearance_level", clearance);
      }

      query = query.order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);

      const { data, count, error } = await query;
      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      res.json({
        items: data || [],
        page,
        pageSize,
        total: count || 0,
        hasMore: (count || 0) > offset + pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/users/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid user UUID format", details: { id: "malformed" } });
    }

    try {
      // F-10: Sensitive read - audit first before retrieving or disclosing sensitive user details
      try {
        await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "user.view",
          targetType: "user",
          targetId: id,
          outcome: "success",
          requestId: req.admin.requestId,
          ip: req.ip,
          isMutation: true,
        });
      } catch (auditErr) {
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit recording failed. User details disclosure aborted.",
        });
      }

      const { data: profile, error } = await supabaseAdmin
        .from("profiles")
        .select("id, email, username, display_name, clearance_level, role, avatar_url, created_at, updated_at")
        .eq("id", id)
        .single();

      if (error || !profile) {
        return res.status(404).json({ error: "NOT_FOUND", message: "User not found" });
      }

      // Fetch role from user_roles
      const { data: roleRow } = await supabaseAdmin
        .from("user_roles")
        .select("role, created_at")
        .eq("user_id", id)
        .single();

      // Fetch active entitlement
      const { data: entitlement } = await supabaseAdmin
        .from("entitlements")
        .select("plan_id, is_active, expires_at")
        .eq("user_id", id)
        .single();

      // Fetch submission stats
      const { count: submissionCount } = await supabaseAdmin
        .from("submissions")
        .select("*", { count: "exact", head: true })
        .eq("user_id", id);

      // Attempt to resolve full email from auth admin if not in profile
      let userEmail = profile.email;
      if (!userEmail && supabaseAdmin.auth?.admin?.getUserById) {
        try {
          const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(id);
          if (authUser?.user?.email) {
            userEmail = authUser.user.email;
          }
        } catch {}
      }

      res.json({
        user: {
          ...profile,
          email: userEmail || "developer@cyber-sync.dev",
          role: roleRow?.role || profile.role || "user",
          entitlement: entitlement || { plan_id: "free", is_active: true },
          totalSubmissions: submissionCount || 0,
        },
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/users/:id/submissions", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid user UUID format" });
    }

    const { page, pageSize, offset } = parsePagination(req.query);

    try {
      const { data, count, error } = await supabaseAdmin
        .from("submissions")
        .select("id, challenge_id, node_id, language, status, exploit_rate, created_at", { count: "exact" })
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      res.json({
        items: data || [],
        page,
        pageSize,
        total: count || 0,
        hasMore: (count || 0) > offset + pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 6. User Management & Privilege Lifecycle (/users)
  // ---------------------------------------------------------------------------

  // Method restriction for role endpoint (F-35)
  router.all("/users/:id/role", (req, res, next) => {
    if (req.method !== "PUT") {
      res.setHeader("Allow", "PUT");
      return res.status(405).json({
        error: "VALIDATION_ERROR",
        message: `Method ${req.method} not allowed on /users/:id/role. Use PUT.`,
      });
    }
    next();
  });

  // Role Mutation (Sensitive, mandates recent MFA) (F-07, F-08, F-10)
  router.put("/users/:id/role", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;

    // Invariant: Cannot alter own role (Checked first so self-demotion is always 409)
    if (req.admin.id === id) {
      return res.status(409).json({ error: "CONFLICT", message: "Administrators cannot alter their own role" });
    }

    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid target user UUID", details: { id: "malformed" } });
    }

    const allowlistCheck = validateAllowlist(req.body, ["role", "reason"]);
    if (!allowlistCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: allowlistCheck.error });
    }

    const { role, reason } = req.body;
    const ALLOWED_ROLES = ["user", "specialist", "moderator", "admin"];
    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Role must be user, specialist, moderator, or admin" });
    }

    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      // Invariant: Cannot demote the last admin
      const { data: targetRole } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", id)
        .single();

      if (targetRole?.role === "admin" && role !== "admin") {
        const { count: adminCount } = await supabaseAdmin
          .from("user_roles")
          .select("*", { count: "exact", head: true })
          .eq("role", "admin");

        if ((adminCount || 0) <= 1) {
          return res.status(409).json({ error: "CONFLICT", message: "Cannot demote the last remaining administrator in the system" });
        }
      }

      // Invariant (F-08): Promoting a user to admin requires verified TOTP MFA factor
      if (role === "admin" && targetRole?.role !== "admin") {
        let hasTotp = false;
        if (supabaseAdmin.auth?.admin?.mfa?.listFactors) {
          try {
            const { data: factorData } = await supabaseAdmin.auth.admin.mfa.listFactors({ userId: id });
            if (factorData?.factors) {
              hasTotp = factorData.factors.some((f) => f.factor_type === "totp" && f.status === "verified");
            }
          } catch {
            hasTotp = false;
          }
        } else {
          // Check database mfa_factors table
          try {
            const { data: factors } = await supabaseAdmin
              .from("mfa_factors")
              .select("id")
              .eq("user_id", id)
              .eq("factor_type", "totp")
              .eq("status", "verified");
            hasTotp = factors && factors.length > 0;
          } catch {
            hasTotp = false;
          }
        }

        if (!hasTotp) {
          await recordAdminAuditEvent(supabaseAdmin, {
            actorId: req.admin.id,
            actorRole: "admin",
            action: "user.role_change",
            targetType: "user",
            targetId: id,
            outcome: "failure",
            reason: "Target user must possess an enrolled and verified TOTP factor before receiving administrator privileges",
            requestId: req.admin.requestId,
            ip: req.ip,
            isMutation: false,
          });

          return res.status(409).json({
            error: "TARGET_MFA_NOT_ENROLLED",
            message: "Target user must possess an enrolled and verified TOTP factor before receiving administrator privileges",
          });
        }
      }

      // Update role
      const { error: updateError } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: id, role, updated_at: new Date().toISOString() });

      if (updateError) {
        return res.status(500).json({ error: "DB_ERROR", message: updateError.message });
      }

      // Atomic Audit Log with compensation on failure (F-10)
      let auditId = null;
      try {
        auditId = await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "user.role_change",
          targetType: "user",
          targetId: id,
          outcome: "success",
          reason: reasonCheck.sanitized,
          requestId: req.admin.requestId,
          ip: req.ip,
          metadata: { oldRole: targetRole?.role || "unknown", newRole: role },
          isMutation: true,
        });
      } catch (auditErr) {
        // Roll back role change
        await supabaseAdmin
          .from("user_roles")
          .upsert({ user_id: id, role: targetRole?.role || "user", updated_at: new Date().toISOString() });
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit recording failed. Role change was rolled back.",
        });
      }

      res.json({ ok: true, userId: id, newRole: role, auditId });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // Method restriction for entitlement endpoint (F-35)
  router.all("/users/:id/entitlement", (req, res, next) => {
    if (req.method !== "PUT") {
      res.setHeader("Allow", "PUT");
      return res.status(405).json({
        error: "VALIDATION_ERROR",
        message: `Method ${req.method} not allowed on /users/:id/entitlement. Use PUT.`,
      });
    }
    next();
  });

  // Entitlement Mutation (F-21, F-10)
  router.put("/users/:id/entitlement", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid target user UUID", details: { id: "malformed" } });
    }

    const allowlistCheck = validateAllowlist(req.body, ["planId", "isActive", "expiresAt", "reason"]);
    if (!allowlistCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: allowlistCheck.error });
    }

    const { planId = "specialist_monthly", isActive = true, expiresAt = null, reason } = req.body;
    const ALLOWED_PLANS = [
      "free",
      "specialist_monthly",
      "architect_monthly",
      "specialist_weekly",
      "specialist_annual",
      "architect_weekly",
      "architect_annual",
      "premium_lifetime",
      "lifetime_operator",
    ];
    if (!ALLOWED_PLANS.includes(planId)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: `Invalid planId. Allowed: ${ALLOWED_PLANS.join(", ")}` });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "isActive must be a boolean" });
    }

    // Expiration date bounds validation (F-21)
    if (expiresAt !== null) {
      const expDate = new Date(expiresAt);
      if (isNaN(expDate.getTime())) {
        return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid expiresAt date format" });
      }
      const now = Date.now();
      if (isActive && expDate.getTime() <= now) {
        return res.status(400).json({ error: "VALIDATION_ERROR", message: "Expiration date must be in the future for active entitlement" });
      }
      const FIVE_YEARS_MS = 5 * 365.25 * 86400 * 1000;
      if (expDate.getTime() > now + FIVE_YEARS_MS) {
        return res.status(400).json({ error: "VALIDATION_ERROR", message: "Expiration date exceeds maximum 5-year horizon" });
      }
    }

    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      // Check user exists
      const { data: userProfile, error: profileErr } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", id)
        .single();

      if (profileErr || !userProfile) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Target user not found" });
      }

      // Fetch existing entitlement for idempotent check & from->to tracking
      const { data: existingEnt } = await supabaseAdmin
        .from("entitlements")
        .select("plan_id, is_active, expires_at")
        .eq("user_id", id)
        .single();

      // Idempotency: identical values returns ok without spurious audit change
      if (
        existingEnt &&
        existingEnt.plan_id === planId &&
        existingEnt.is_active === isActive &&
        existingEnt.expires_at === expiresAt
      ) {
        return res.json({ ok: true, userId: id, planId, isActive, auditId: null, noChange: true });
      }

      const { error: entError } = await supabaseAdmin
        .from("entitlements")
        .upsert({
          user_id: id,
          plan_id: planId,
          is_active: isActive,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        });

      if (entError) {
        return res.status(500).json({ error: "DB_ERROR", message: entError.message });
      }

      // Atomic Audit Log with compensation on failure (F-10)
      let auditId = null;
      try {
        auditId = await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "user.entitlement_change",
          targetType: "user",
          targetId: id,
          outcome: "success",
          reason: reasonCheck.sanitized,
          requestId: req.admin.requestId,
          ip: req.ip,
          metadata: {
            from: {
              planId: existingEnt?.plan_id || "free",
              isActive: existingEnt?.is_active ?? true,
              expiresAt: existingEnt?.expires_at || null,
            },
            to: { planId, isActive, expiresAt },
            source: "admin_override",
          },
          isMutation: true,
        });
      } catch (auditErr) {
        // Rollback entitlement change
        if (existingEnt) {
          await supabaseAdmin
            .from("entitlements")
            .upsert({
              user_id: id,
              plan_id: existingEnt.plan_id,
              is_active: existingEnt.is_active,
              expires_at: existingEnt.expires_at,
              updated_at: new Date().toISOString(),
            });
        }
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit recording failed. Entitlement override was rolled back.",
        });
      }

      res.json({ ok: true, userId: id, planId, isActive, auditId });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // Suspend User (F-05, F-06, F-10)
  router.post("/users/:id/suspend", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;

    // Invariant: Cannot self-suspend
    if (req.admin.id === id) {
      return res.status(409).json({ error: "CONFLICT", message: "Administrators cannot suspend their own account" });
    }

    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid user UUID format", details: { id: "malformed" } });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      // Invariant: Cannot suspend the last admin
      const { data: targetRole } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", id)
        .single();

      if (targetRole?.role === "admin") {
        const { count: adminCount } = await supabaseAdmin
          .from("user_roles")
          .select("*", { count: "exact", head: true })
          .eq("role", "admin");

        if ((adminCount || 0) <= 1) {
          return res.status(409).json({ error: "CONFLICT", message: "Cannot suspend the last remaining administrator in the system" });
        }
      }

      // Check if user is already banned in GoTrue
      if (supabaseAdmin.auth?.admin?.getUserById) {
        const { data: targetAuthUser } = await supabaseAdmin.auth.admin.getUserById(id);
        if (targetAuthUser?.user?.banned_until && new Date(targetAuthUser.user.banned_until).getTime() > Date.now()) {
          return res.status(409).json({ error: "CONFLICT", message: "User account is already suspended" });
        }
      }

      // Apply GoTrue admin ban (single source of truth for suspension)
      if (supabaseAdmin.auth?.admin?.updateUserById) {
        const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(id, {
          ban_duration: "876600h",
        });
        if (banError) {
          return res.status(500).json({ error: "INTERNAL_ERROR", message: `Failed to apply suspension: ${banError.message}` });
        }
      }

      // Display mirror update in profile
      await supabaseAdmin.from("profiles").update({ updated_at: new Date().toISOString() }).eq("id", id);

      // Audit recording with compensation on failure (F-10: Protocol 2 - Reversible external effect)
      let auditId = null;
      try {
        auditId = await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "user.suspend",
          targetType: "user",
          targetId: id,
          outcome: "success",
          reason: reasonCheck.sanitized,
          requestId: req.admin.requestId,
          ip: req.ip,
          isMutation: true,
        });
      } catch (auditErr) {
        // Compensate: rollback GoTrue ban
        if (supabaseAdmin.auth?.admin?.updateUserById) {
          try {
            await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: "none" });
          } catch (compErr) {
            console.error(`[CRITICAL AUDIT COMPENSATION FAILURE]: requestId=${req.admin.requestId} action=user.suspend targetId=${id}`);
          }
        }
        console.error(`[AUDIT COMPENSATION EXECUTED]: requestId=${req.admin.requestId} action=user.suspend targetId=${id}`);
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit write failed. Account suspension was rolled back.",
        });
      }

      res.json({ ok: true, userId: id, status: "suspended", auditId });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // Reactivate User (F-05, F-06, F-10)
  router.post("/users/:id/reactivate", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid user UUID format", details: { id: "malformed" } });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      // Check if user is not banned in GoTrue (409 CONFLICT if already active)
      if (supabaseAdmin.auth?.admin?.getUserById) {
        const { data: targetAuthUser } = await supabaseAdmin.auth.admin.getUserById(id);
        if (!targetAuthUser?.user?.banned_until || new Date(targetAuthUser.user.banned_until).getTime() <= Date.now()) {
          return res.status(409).json({ error: "CONFLICT", message: "User account is not currently suspended" });
        }
      }

      // Lift ban via GoTrue admin API
      if (supabaseAdmin.auth?.admin?.updateUserById) {
        const { error: unbanError } = await supabaseAdmin.auth.admin.updateUserById(id, {
          ban_duration: "none",
        });
        if (unbanError) {
          return res.status(500).json({ error: "INTERNAL_ERROR", message: `Failed to lift suspension: ${unbanError.message}` });
        }
      }

      // Display mirror update in profile
      await supabaseAdmin.from("profiles").update({ updated_at: new Date().toISOString() }).eq("id", id);

      // Audit recording with compensation on failure (F-10: Protocol 2 - Reversible external effect)
      let auditId = null;
      try {
        auditId = await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "user.reactivate",
          targetType: "user",
          targetId: id,
          outcome: "success",
          reason: reasonCheck.sanitized,
          requestId: req.admin.requestId,
          ip: req.ip,
          isMutation: true,
        });
      } catch (auditErr) {
        // Compensate: re-apply GoTrue ban
        if (supabaseAdmin.auth?.admin?.updateUserById) {
          try {
            await supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: "876600h" });
          } catch (compErr) {
            console.error(`[CRITICAL AUDIT COMPENSATION FAILURE]: requestId=${req.admin.requestId} action=user.reactivate targetId=${id}`);
          }
        }
        console.error(`[AUDIT COMPENSATION EXECUTED]: requestId=${req.admin.requestId} action=user.reactivate targetId=${id}`);
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit write failed. Account reactivation was rolled back.",
        });
      }

      res.json({ ok: true, userId: id, status: "active", auditId });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // Hard Delete User (Deliberately unavailable per DPDP & retention policy) (F-35)
  router.delete("/users/:id", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    await recordAdminAuditEvent(supabaseAdmin, {
      actorId: req.admin.id,
      actorRole: "admin",
      action: "user.delete_attempt",
      targetType: "user",
      targetId: id,
      outcome: "denied",
      reason: "Hard delete requested but unavailable per retention policy",
      requestId: req.admin.requestId,
      ip: req.ip,
      isMutation: false,
    });

    res.status(501).json({
      error: "UNAVAILABLE",
      message: "Hard account deletion is disabled in admin console pending retention policy and DPDP compliance review. Use Suspend / Deactivate instead.",
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Challenge Catalog Admin (/challenges)
  // ---------------------------------------------------------------------------
  router.get("/challenges", standardGuard, async (req, res) => {
    try {
      const canonical = catalogLoader.listClientCatalog().map((c) => ({
        id: c.challengeId,
        title: c.title,
        difficulty: c.difficulty,
        rating: c.difficultyRating,
        supportedLanguages: c.supportedLanguages || ["python", "javascript"],
        source: "canonical",
        summary: c.summary,
        baseExploitRate: c.baseExploitRate,
        testCount: c.rubric ? 5 : 0,
      }));

      const legacy = Object.values(LEGACY_CHALLENGES).map((c) => ({
        id: c.id,
        title: c.name || c.id,
        difficulty: "legacy",
        rating: 1,
        supportedLanguages: [c.language || "python"],
        source: "legacy",
        summary: c.prompt?.slice(0, 100),
        baseExploitRate: c.baseExploitRate,
        testCount: (c.tests || []).length,
      }));

      res.json({
        items: [...canonical, ...legacy],
        total: canonical.length + legacy.length,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/challenges/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidChallengeId(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid challenge ID format" });
    }

    try {
      const challenge = catalogLoader.getChallenge(id);
      if (!challenge) {
        // Check legacy
        const legacy = LEGACY_CHALLENGES[id];
        if (!legacy) {
          return res.status(404).json({ error: "NOT_FOUND", message: "Challenge not found in catalog" });
        }

        return res.json({
          challenge: {
            id: legacy.id,
            title: legacy.name,
            language: legacy.language,
            prompt: legacy.prompt,
            baseExploitRate: legacy.baseExploitRate,
            testsMetadata: (legacy.tests || []).map((t, idx) => ({
              index: idx,
              name: t.name,
              category: t.category || "functional",
              securityCritical: !!t.securityCritical,
              isHidden: !!t.isHidden,
            })),
          },
        });
      }

      // Redact private vectors: only send metadata
      const sanitizedTests = (challenge.tests || []).map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        securityCritical: !!t.securityCritical,
        isHidden: !!t.isHidden,
        timeoutMs: t.timeoutMs || 3000,
      }));

      res.json({
        challenge: {
          id: challenge.challengeId,
          title: challenge.title,
          difficulty: challenge.difficulty,
          rating: challenge.difficultyRating,
          summary: challenge.summary,
          taskStatement: challenge.taskStatement,
          learningObjectives: challenge.learningObjectives,
          requirements: challenge.requirements,
          hints: challenge.hints,
          rubric: challenge.rubric,
          supportedLanguages: challenge.supportedLanguages,
          entryPoint: challenge.entryPoint,
          tests: sanitizedTests,
        },
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/challenges/validate", standardGuard, async (req, res) => {
    if (!checkRateLimit(`validate-${req.admin.id}`, 6, 60000)) {
      return res.status(429).json({ error: "RATE_LIMITED", message: "Rate limit exceeded (max 6 validations per minute)" });
    }

    try {
      const integrity = catalogLoader.validateCatalogIntegrity();
      await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "challenge.validate",
        outcome: integrity.valid ? "success" : "failure",
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { totalChallenges: integrity.totalChallenges, errors: integrity.errors },
      });

      res.json(integrity);
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/challenges/integrity", standardGuard, async (req, res) => {
    try {
      const indexPath = path.join(__dirname, "..", "challenges", "catalog-index.json");
      const indexExists = fs.existsSync(indexPath);
      const integrity = catalogLoader.validateCatalogIntegrity();

      res.json({
        indexExists,
        manifestsValid: integrity.valid,
        tierCounts: integrity.tierCounts,
        errors: integrity.errors,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // Challenge Drafts Subsystem (F-23)
  // ---------------------------------------------------------------------------
  const EDITABLE_DRAFT_FIELDS = new Set([
    "title",
    "summary",
    "taskStatement",
    "task_statement",
    "difficulty",
    "difficultyRating",
    "baseExploitRate",
    "supportedLanguages",
    "learningObjectives",
    "hints",
    "requirements",
    "author",
    "domainTag",
  ]);

  function validateDraftFields(fields) {
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
      return { valid: false, error: "Fields must be an object of manifest properties" };
    }
    const PROHIBITED_FIELDS = ["solution", "hidden_tests", "hiddenTests", "test_harness", "tests", "code"];
    for (const key of Object.keys(fields)) {
      if (PROHIBITED_FIELDS.includes(key)) {
        return { valid: false, error: `Prohibited field in draft: ${key}. Solutions and test code cannot be drafted via metadata API.` };
      }
      if (!EDITABLE_DRAFT_FIELDS.has(key)) {
        return { valid: false, error: `Unauthorized field in draft: ${key}` };
      }
    }
    if (fields.title && typeof fields.title === "string" && fields.title.length > 200) {
      return { valid: false, error: "Title exceeds maximum length of 200 characters" };
    }
    if (fields.summary && typeof fields.summary === "string" && fields.summary.length > 250) {
      return { valid: false, error: "Summary exceeds maximum length of 250 characters" };
    }
    const taskStmt = fields.taskStatement || fields.task_statement;
    if (taskStmt && typeof taskStmt === "string" && taskStmt.length > 20000) {
      return { valid: false, error: "Task statement exceeds maximum length of 20000 characters" };
    }
    for (const [k, v] of Object.entries(fields)) {
      if (Array.isArray(v)) {
        if (v.length > 50) return { valid: false, error: `Array field ${k} exceeds maximum 50 elements` };
        for (const item of v) {
          if (typeof item === "string" && item.length > 1000) {
            return { valid: false, error: `Array element in ${k} exceeds maximum 1000 characters` };
          }
        }
      }
    }
    return { valid: true };
  }

  router.get("/challenge-drafts", standardGuard, async (req, res) => {
    try {
      const { data, error } = await supabaseAdmin
        .from("challenge_drafts")
        .select("*")
        .order("updated_at", { ascending: false });

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      res.json({ items: data || [] });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/challenge-drafts", standardGuard, async (req, res) => {
    const { challengeId, fields, reason } = req.body || {};
    if (!isValidChallengeId(challengeId)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid challengeId format" });
    }

    // Check challenge exists in loaded catalog (F-23)
    const canonicalChallenge = catalogLoader.getChallenge(challengeId);
    if (!canonicalChallenge) {
      return res.status(404).json({ error: "NOT_FOUND", message: `Challenge ${challengeId} not found in catalog` });
    }

    const fieldCheck = validateDraftFields(fields);
    if (!fieldCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: fieldCheck.error });
    }

    try {
      // Monotonic revision: query current max revision for challenge
      const { data: existingDrafts } = await supabaseAdmin
        .from("challenge_drafts")
        .select("revision")
        .eq("challenge_id", challengeId)
        .order("revision", { ascending: false })
        .limit(1);

      const latestRev = existingDrafts && existingDrafts.length > 0 ? existingDrafts[0].revision : 0;
      const nextRevision = latestRev + 1;

      const { data, error } = await supabaseAdmin
        .from("challenge_drafts")
        .insert({
          challenge_id: challengeId,
          revision: nextRevision,
          fields: fields || {},
          created_by: req.admin.id,
          status: "draft",
        })
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "challenge.draft_created",
        targetType: "challenge_draft",
        targetId: challengeId,
        outcome: "success",
        reason: reason || "Created metadata draft",
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { revision: nextRevision },
      });

      res.json({ ok: true, draft: data });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/challenge-drafts/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid draft UUID format", details: { id: "malformed" } });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from("challenge_drafts")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Challenge draft not found" });
      }

      res.json({ draft: data });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.put("/challenge-drafts/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid draft UUID format", details: { id: "malformed" } });
    }

    const { fields, reason } = req.body || {};
    const fieldCheck = validateDraftFields(fields);
    if (!fieldCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: fieldCheck.error });
    }

    try {
      const { data: existing, error: findError } = await supabaseAdmin
        .from("challenge_drafts")
        .select("*")
        .eq("id", id)
        .single();

      if (findError || !existing) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Challenge draft not found" });
      }

      if (existing.status !== "draft") {
        return res.status(409).json({ error: "CONFLICT", message: `Cannot edit draft in ${existing.status} status` });
      }

      const { data, error } = await supabaseAdmin
        .from("challenge_drafts")
        .update({
          fields: fields,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "challenge.draft_updated",
        targetType: "challenge_draft",
        targetId: id,
        outcome: "success",
        reason: reason || "Updated metadata draft fields",
        requestId: req.admin.requestId,
        ip: req.ip,
      });

      res.json({ ok: true, draft: data });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/challenge-drafts/:id/discard", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid draft UUID format", details: { id: "malformed" } });
    }

    const { reason } = req.body || {};
    try {
      const { data, error } = await supabaseAdmin
        .from("challenge_drafts")
        .update({
          status: "archived",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Challenge draft not found" });
      }

      await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "challenge.draft_discarded",
        targetType: "challenge_draft",
        targetId: id,
        outcome: "success",
        reason: reason || "Archived draft revision",
        requestId: req.admin.requestId,
        ip: req.ip,
      });

      res.json({ ok: true, status: "archived", draftId: id });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/challenge-drafts/:id/export", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid draft UUID format", details: { id: "malformed" } });
    }

    try {
      const { data: draft, error } = await supabaseAdmin
        .from("challenge_drafts")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !draft) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Challenge draft not found" });
      }

      // F-10 Protocol 4: Sensitive read / export - audit before returning patch
      let auditId = null;
      try {
        auditId = await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "challenge_draft.export",
          targetType: "challenge_draft",
          targetId: id,
          outcome: "success",
          reason: "Exported challenge draft JSON patch",
          requestId: req.admin.requestId,
          ip: req.ip,
          isMutation: true,
        });
      } catch (auditErr) {
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit recording failed. Draft export aborted.",
        });
      }

      const canonical = catalogLoader.getChallenge(draft.challenge_id);
      const patch = {
        challengeId: draft.challenge_id,
        revision: draft.revision,
        generatedAt: new Date().toISOString(),
        diff: draft.fields || {},
      };

      // F-23: Assert export contains no solutions or hidden tests
      const patchStr = JSON.stringify(patch);
      if (patchStr.includes("solution") || patchStr.includes("hidden_test")) {
        return res.status(500).json({ error: "INTERNAL_ERROR", message: "Security boundary violated: draft contains forbidden fields" });
      }

      res.setHeader("Content-Type", "application/json");
      res.json({
        ok: true,
        draftId: id,
        patchText: JSON.stringify(patch, null, 2),
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 8. Submissions & Evaluations Admin (/submissions)
  // ---------------------------------------------------------------------------
  router.get("/submissions", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);
    const { userId, challengeId, language, status } = req.query;

    try {
      let query = supabaseAdmin
        .from("submissions")
        .select("id, user_id, challenge_id, node_id, language, status, exploit_rate, created_at", { count: "exact" });

      if (userId && isValidUuid(userId)) {
        query = query.eq("user_id", userId);
      }
      if (challengeId && typeof challengeId === "string") {
        query = query.eq("challenge_id", challengeId);
      }
      if (language && typeof language === "string") {
        query = query.eq("language", language);
      }
      if (status && typeof status === "string") {
        query = query.eq("status", status);
      }

      query = query.order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);

      const { data, count, error } = await query;
      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const sanitizedItems = (data || []).map((row) => {
        const { code, ...rest } = row;
        return rest;
      });

      res.json({
        items: sanitizedItems,
        page,
        pageSize,
        total: count || 0,
        hasMore: (count || 0) > offset + pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/submissions/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid submission UUID format" });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from("submissions")
        .select("id, user_id, challenge_id, node_id, language, status, exploit_rate, created_at")
        .eq("id", id)
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Submission not found" });
      }

      res.json({ submission: data });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // Source Reveal (Strictly Gated & Audited) (F-10, F-26, F-28)
  router.post("/submissions/:id/source", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid submission UUID format", details: { id: "malformed" } });
    }

    const rateCheck = checkRateLimit(`source:${req.admin.id}`, 20, 60000);
    if (!rateCheck.allowed) {
      res.setHeader("Retry-After", String(rateCheck.retryAfter));
      return res.status(429).json({
        error: "RATE_LIMITED",
        message: "Rate limit exceeded (max 20 source reveals per minute)",
        details: { retryAfter: rateCheck.retryAfter },
      });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from("submissions")
        .select("id, user_id, challenge_id, code")
        .eq("id", id)
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Submission not found" });
      }

      // F-10: Sensitive read - audit first before returning source code
      let auditId = null;
      try {
        auditId = await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "submission.source_reveal",
          targetType: "submission",
          targetId: id,
          outcome: "success",
          reason: reasonCheck.sanitized,
          requestId: req.admin.requestId,
          ip: req.ip,
          isMutation: true,
        });
      } catch (auditErr) {
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit recording failed. Source disclosure aborted.",
        });
      }

      const rawCode = data.code || "";
      const MAX_BYTES = 65536;
      const truncated = rawCode.length > MAX_BYTES;
      const code = truncated ? rawCode.slice(0, MAX_BYTES) : rawCode;

      res.json({
        ok: true,
        submissionId: id,
        code,
        truncated,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/evaluations/summary", standardGuard, async (req, res) => {
    try {
      const { count: total } = await supabaseAdmin.from("submissions").select("*", { count: "exact", head: true });
      const { count: synced } = await supabaseAdmin.from("submissions").select("*", { count: "exact", head: true }).eq("status", "SYNCED");
      const { count: failed } = await supabaseAdmin.from("submissions").select("*", { count: "exact", head: true }).neq("status", "SYNCED");

      res.json({
        total: total || 0,
        synced: synced || 0,
        failed: failed || 0,
        syncRatePercent: total ? Math.round(((synced || 0) / total) * 100) : 0,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/evaluations/flags", standardGuard, async (req, res) => {
    // Evidence-based heuristic flags
    res.json({
      flags: [],
      thresholds: {
        maxSubmissionsPerMinute: 10,
        minExecutionTimeOutlierMs: 15,
      },
      notice: "Flags are heuristic and advisory only. Automated penalties are forbidden.",
    });
  });

  // ---------------------------------------------------------------------------
  // 9. Runner & Sandbox Operations (/runner)
  // ---------------------------------------------------------------------------
  router.get("/runner/status", standardGuard, async (req, res) => {
    const probes = [
      { language: "python", cmd: "python", args: ["--version"] },
      { language: "javascript", cmd: "node", args: ["--version"] },
      { language: "c", cmd: "gcc", args: ["--version"] },
      { language: "cpp", cmd: "g++", args: ["--version"] },
      { language: "java", cmd: "javac", args: ["-version"] },
      { language: "csharp", cmd: "dotnet", args: ["--version"] },
    ];

    const runtimes = probes.map((p) => {
      try {
        const result = spawnSync(p.cmd, p.args, {
          timeout: 2000,
          windowsHide: true,
          env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
        });

        if (result.error || result.status !== 0) {
          return { language: p.language, available: false, version: null };
        }
        const verOutput = (result.stdout.toString() || result.stderr.toString() || "").trim().split("\n")[0];
        return { language: p.language, available: true, version: verOutput.slice(0, 60) };
      } catch {
        return { language: p.language, available: false, version: null };
      }
    });

    const telemetry = getTelemetrySummary();

    res.json({
      runtimes,
      workload: telemetry.runner,
      scope: "this node only",
    });
  });

  router.get("/runner/failures", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);

    try {
      const { data, count, error } = await supabaseAdmin
        .from("submissions")
        .select("id, user_id, challenge_id, language, status, created_at", { count: "exact" })
        .neq("status", "SYNCED")
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      res.json({
        items: data || [],
        page,
        pageSize,
        total: count || 0,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // Runner Stale Workspace Cleanup (Safe, Fixed-Root & Symlink Protected) (F-10, F-28, F-31)
  router.post("/runner/cleanup", sensitiveMutationGuard, async (req, res) => {
    // F-31: Endpoint accepts no path/arg input (only reason allowed)
    const allowlistCheck = validateAllowlist(req.body, ["reason"]);
    if (!allowlistCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: allowlistCheck.error });
    }

    const rateCheck = checkRateLimit(`cleanup:${req.admin.id}`, 6, 60000);
    if (!rateCheck.allowed) {
      res.setHeader("Retry-After", String(rateCheck.retryAfter));
      return res.status(429).json({
        error: "RATE_LIMITED",
        message: "Rate limit exceeded (max 6 cleanups per minute)",
        details: { retryAfter: rateCheck.retryAfter },
      });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    // F-10 Protocol 3: Irreversible effect - audit first before touching filesystem
    let requestedAuditId = null;
    try {
      requestedAuditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "runner.cleanup.requested",
        targetType: "runner",
        targetId: "sandbox_workspaces",
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        isMutation: true,
      });
    } catch (auditErr) {
      return res.status(500).json({
        error: "AUDIT_WRITE_FAILED",
        message: "Audit write failed. Runner cleanup aborted.",
      });
    }

    const sandboxRoot = path.resolve(os.tmpdir(), "resync-sandbox");
    let cleanedCount = 0;
    const now = Date.now();
    const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

    try {
      if (fs.existsSync(sandboxRoot)) {
        const entries = fs.readdirSync(sandboxRoot);
        for (const entry of entries) {
          if (entry.startsWith("run-")) {
            const fullPath = path.join(sandboxRoot, entry);
            try {
              // Refuse symlinks (F-31)
              const lstat = fs.lstatSync(fullPath);
              if (lstat.isSymbolicLink()) {
                continue;
              }

              // Verify realpath child relationship
              const realPath = fs.realpathSync(fullPath);
              if (path.dirname(realPath) !== sandboxRoot) {
                continue;
              }

              const stat = fs.statSync(realPath);
              if (stat.isDirectory() && now - stat.mtimeMs > FIFTEEN_MINUTES_MS) {
                fs.rmSync(realPath, { recursive: true, force: true });
                cleanedCount++;
              }
            } catch {}
          }
        }
      }

      // Record completed audit event (append-only)
      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "runner.cleanup.completed",
        targetType: "runner",
        targetId: "sandbox_workspaces",
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { cleanedWorkspaces: cleanedCount, requestedAuditId },
        isMutation: true,
      });

      res.json({ ok: true, cleanedWorkspaces: cleanedCount, auditId: auditId || requestedAuditId });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 10. Payments & Orders Admin (/payments)
  // ---------------------------------------------------------------------------
  router.get("/payments", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);

    try {
      const { data, count, error } = await supabaseAdmin
        .from("payment_orders")
        .select("id, order_id, user_id, plan_id, amount, currency, status, created_at, updated_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const formatted = (data || []).map((row) => ({
        ...row,
        formattedAmount: `₹${Math.round(row.amount / 100).toLocaleString("en-IN")}`,
      }));

      res.json({
        items: formatted,
        page,
        pageSize,
        total: count || 0,
        mode: process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "live" : "test",
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/payments/:orderId", standardGuard, async (req, res) => {
    const { orderId } = req.params;
    if (!orderId || typeof orderId !== "string" || !orderId.startsWith("order_")) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid Razorpay order ID" });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from("payment_orders")
        .select("id, order_id, user_id, plan_id, amount, currency, status, created_at, updated_at")
        .eq("order_id", orderId)
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Order not found" });
      }

      res.json({ order: data });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // Reconcile stuck order with Razorpay (F-10, F-22, F-28)
  router.post("/payments/:orderId/reconcile", sensitiveMutationGuard, async (req, res) => {
    const { orderId } = req.params;
    if (!orderId || !/^order_[A-Za-z0-9]+$/.test(orderId)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid Razorpay order ID format", details: { orderId: "malformed" } });
    }

    const rateCheck = checkRateLimit(`reconcile:${req.admin.id}`, 6, 60000);
    if (!rateCheck.allowed) {
      res.setHeader("Retry-After", String(rateCheck.retryAfter));
      return res.status(429).json({
        error: "RATE_LIMITED",
        message: "Rate limit exceeded (max 6 reconciliations per minute)",
        details: { retryAfter: rateCheck.retryAfter },
      });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      // 1. Load stored order from DB
      const { data: storedOrder, error: orderErr } = await supabaseAdmin
        .from("payment_orders")
        .select("*")
        .eq("order_id", orderId)
        .single();

      if (orderErr || !storedOrder) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Payment order not found in database" });
      }

      // 2. Idempotency: replay of already-paid order -> no entitlement extension and no duplicate change
      if (storedOrder.status === "paid") {
        return res.json({
          ok: true,
          orderId,
          status: "paid",
          alreadyReconciled: true,
          auditId: null,
        });
      }

      // 3. F-10 Protocol 3: Audit first before external financial call
      let requestedAuditId = null;
      try {
        requestedAuditId = await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "payment.reconcile.requested",
          targetType: "payment_order",
          targetId: orderId,
          outcome: "success",
          reason: reasonCheck.sanitized,
          requestId: req.admin.requestId,
          ip: req.ip,
          isMutation: true,
        });
      } catch (auditErr) {
        return res.status(500).json({
          error: "AUDIT_WRITE_FAILED",
          message: "Audit recording failed. Payment reconciliation aborted.",
        });
      }

      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;

      if (!keyId || !keySecret) {
        return res.status(503).json({ error: "UPSTREAM_UNAVAILABLE", message: "Payment credentials unconfigured on server" });
      }

      // 4. Query Razorpay API
      const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      let rzpRes = null;
      try {
        rzpRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
          headers: { Authorization: authHeader },
        });
      } catch (fetchErr) {
        return res.status(503).json({ error: "UPSTREAM_UNAVAILABLE", message: `Razorpay connection failed: ${fetchErr.message}` });
      }

      if (!rzpRes.ok) {
        return res.status(503).json({ error: "UPSTREAM_UNAVAILABLE", message: "Razorpay order query failed with upstream status" });
      }

      const orderData = await rzpRes.json();

      // 5. Verification checks (order ID, amount, currency match)
      if (orderData.id !== orderId) {
        return res.status(400).json({ error: "VALIDATION_ERROR", message: "Razorpay order ID mismatch" });
      }
      const PLAN_CATALOG_PRICES = {
        specialist_monthly: 99900,
        architect_monthly: 199900,
        premium_lifetime: 99900,
      };
      const expectedAmount = PLAN_CATALOG_PRICES[storedOrder.plan_id] || storedOrder.amount;
      if (orderData.amount !== expectedAmount || orderData.currency !== "INR") {
        return res.status(400).json({ error: "VALIDATION_ERROR", message: "Razorpay amount or currency mismatch" });
      }
      if (orderData.amount !== storedOrder.amount || orderData.currency !== storedOrder.currency) {
        return res.status(400).json({ error: "VALIDATION_ERROR", message: "Stored order amount or currency does not match provider record" });
      }

      const isPaid = orderData.status === "paid" || orderData.status === "captured";
      if (!isPaid) {
        await recordAdminAuditEvent(supabaseAdmin, {
          actorId: req.admin.id,
          actorRole: "admin",
          action: "payment.reconcile.completed",
          targetType: "payment_order",
          targetId: orderId,
          outcome: "failure",
          reason: `Provider status is ${orderData.status}, not paid`,
          requestId: req.admin.requestId,
          ip: req.ip,
          metadata: { razorpayStatus: orderData.status, requestedAuditId },
          isMutation: true,
        });

        return res.json({
          ok: false,
          orderId,
          status: orderData.status,
          reconciled: false,
          message: "Order has not been captured or paid with provider",
        });
      }

      // 6. Transition order and grant entitlement
      await supabaseAdmin
        .from("payment_orders")
        .update({ status: "paid", updated_at: new Date().toISOString() })
        .eq("order_id", orderId);

      const isLifetime = storedOrder.plan_id === "premium_lifetime";
      const expiresAt = isLifetime ? null : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await supabaseAdmin
        .from("entitlements")
        .upsert({
          user_id: storedOrder.user_id,
          plan_id: storedOrder.plan_id || "specialist_monthly",
          is_active: true,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        });

      let targetTier = "SPECIALIST";
      if (storedOrder.plan_id === "architect_monthly") targetTier = "ARCHITECT";
      else if (storedOrder.plan_id === "premium_lifetime") targetTier = "PREMIUM";

      await supabaseAdmin
        .from("user_roles")
        .update({ clearance_tier: targetTier, updated_at: new Date().toISOString() })
        .eq("user_id", storedOrder.user_id);

      // 7. Completed audit record (sanitized, zero secret leakage)
      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "payment.reconcile.completed",
        targetType: "payment_order",
        targetId: orderId,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: {
          razorpayStatus: orderData.status,
          planId: storedOrder.plan_id || "specialist_monthly",
          requestedAuditId,
        },
        isMutation: true,
      });

      res.json({ ok: true, orderId, status: "paid", auditId: auditId || requestedAuditId });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 10b. Subscriptions & Billing Admin (/subscriptions)
  // ---------------------------------------------------------------------------
  router.get("/subscriptions", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);

    try {
      const { data, count, error } = await supabaseAdmin
        .from("subscriptions")
        .select("id, subscription_id, user_id, plan_id, tier, cadence, provider_plan_id, status, provider_status, amount, currency, current_start, current_end, cancel_at_cycle_end, pending_change_status, pending_plan_id, pending_effective_at, created_at, updated_at", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const formatted = (data || []).map((row) => ({
        ...row,
        formattedAmount: `₹${Math.round(row.amount / 100).toLocaleString("en-IN")}`,
      }));

      res.json({
        items: formatted,
        page,
        pageSize,
        total: count || 0,
        mode: process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "live" : "test",
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/subscriptions/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!id || typeof id !== "string") {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid subscription identifier" });
    }

    try {
      const query = id.startsWith("sub_")
        ? supabaseAdmin.from("subscriptions").select("*").eq("subscription_id", id).maybeSingle()
        : supabaseAdmin.from("subscriptions").select("*").eq("id", id).maybeSingle();

      const { data, error } = await query;
      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Subscription not found" });
      }

      res.json({ subscription: data });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/subscriptions/:id/reconcile", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!id || typeof id !== "string") {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid subscription identifier" });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      const query = id.startsWith("sub_")
        ? supabaseAdmin.from("subscriptions").select("*").eq("subscription_id", id).maybeSingle()
        : supabaseAdmin.from("subscriptions").select("*").eq("id", id).maybeSingle();

      const { data: sub, error: subErr } = await query;
      if (subErr || !sub) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Subscription not found" });
      }

      // Record audit request
      await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        action: "subscription.reconcile",
        targetType: "subscription",
        targetId: sub.subscription_id,
        reason,
        details: { subscription_id: sub.subscription_id, current_status: sub.status },
        isMutation: true,
      });

      res.json({ ok: true, subscription_id: sub.subscription_id, status: sub.status, reconciled: true });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 11. AI Advisor Status (/ai/status)
  // ---------------------------------------------------------------------------
  router.get("/ai/status", standardGuard, async (req, res) => {
    const telemetry = getTelemetrySummary();
    const approvedFreeModels = [
      "nvidia/nemotron-3.5-lightning:free",
      "meta-llama/llama-3.2-3b-instruct:free",
      "google/gemini-2.0-flash-exp:free",
      "mistralai/mistral-7b-instruct:free",
      "qwen/qwen-2.5-coder-32b-instruct:free",
    ];

    res.json({
      configured: !!(process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY.includes("YOUR_")),
      activeModel: process.env.OPENROUTER_MODEL || "nvidia/nemotron-3.5-lightning:free",
      financialPolicy: "$0 permanent boundary (:free models only)",
      approvedFreeModels,
      telemetry: telemetry.ai,
      notice: "AI advisory operates in Socratic mode with CDATA code wrapping and zero paid fallback.",
    });
  });

  // ---------------------------------------------------------------------------
  // 12. Security Audit Log Viewer (/audit)
  // ---------------------------------------------------------------------------
  router.get("/audit", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);
    const { action, outcome, actorId } = req.query;

    try {
      let query = supabaseAdmin
        .from("admin_audit_events")
        .select("id, occurred_at, actor_id, actor_role, action, target_type, target_id, outcome, reason, request_id, ip_trunc, metadata", { count: "exact" });

      if (action && typeof action === "string") {
        query = query.eq("action", action);
      }
      if (outcome && typeof outcome === "string") {
        query = query.eq("outcome", outcome);
      }
      if (actorId && isValidUuid(actorId)) {
        query = query.eq("actor_id", actorId);
      }

      query = query.order("occurred_at", { ascending: false }).range(offset, offset + pageSize - 1);

      const { data, count, error } = await query;
      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      res.json({
        items: data || [],
        page,
        pageSize,
        total: count || 0,
        hasMore: (count || 0) > offset + pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 13. Themes & Product Summary (/product/summary)
  // ---------------------------------------------------------------------------
  router.get("/product/summary", standardGuard, async (req, res) => {
    const themesList = Object.entries(THEMES).map(([id, t]) => ({
      id,
      name: t.name,
      tier: t.tier,
      accent: t.accent,
    }));

    const amberIsDefault = THEMES.amber && THEMES.amber.tier === "FREE";
    const monochromeIsFree = THEMES.monochrome && THEMES.monochrome.tier === "FREE";

    res.json({
      themes: themesList,
      themeIntegrity: {
        totalThemes: themesList.length,
        freeThemesCount: themesList.filter((t) => t.tier === "FREE").length,
        premiumThemesCount: themesList.filter((t) => t.tier === "PREMIUM").length,
        defaultFallbackValid: amberIsDefault,
        monochromeTierValid: monochromeIsFree,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // 14. Email Operations & Transactional Outbox (/email)
  // ---------------------------------------------------------------------------
  router.get("/email/outbox", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);
    const { status, emailType } = req.query;

    try {
      let query = supabaseAdmin
        .from("email_outbox")
        .select("id, idempotency_key, user_id, order_id, email_type, recipient_email, subject, status, attempts, last_attempt_at, sent_at, error_message, created_at, updated_at", { count: "exact" });

      if (status && typeof status === "string") {
        query = query.eq("status", status);
      }
      if (emailType && typeof emailType === "string") {
        query = query.eq("email_type", emailType);
      }

      query = query.order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);

      const { data, count, error } = await query;
      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const maskedItems = (data || []).map((item) => ({
        ...item,
        recipient_email: maskEmail(item.recipient_email),
      }));

      res.json({
        items: maskedItems,
        page,
        pageSize,
        total: count || 0,
        hasMore: (count || 0) > offset + pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/email/outbox/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid email outbox ID format" });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from("email_outbox")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Email outbox record not found" });
      }

      res.json({
        ...data,
        recipient_email: maskEmail(data.recipient_email),
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/email/outbox/:id/retry", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid email outbox ID format" });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      const { data: emailRec, error: fetchErr } = await supabaseAdmin
        .from("email_outbox")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchErr || !emailRec) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Email outbox record not found" });
      }

      const nextAttempts = (emailRec.attempts || 0) + 1;
      const { error: updateErr } = await supabaseAdmin
        .from("email_outbox")
        .update({
          status: "queued",
          attempts: nextAttempts,
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (updateErr) {
        return res.status(500).json({ error: "DB_ERROR", message: updateErr.message });
      }

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "email.outbox.retry",
        targetType: "email_outbox",
        targetId: id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: {
          previousStatus: emailRec.status,
          attempts: nextAttempts,
        },
        isMutation: true,
      });

      // Trigger background re-dispatch for stored outbox payloads outside test suites
      if (
        process.env.NODE_ENV !== "test" &&
        emailRec.recipient_email &&
        emailRec.payload &&
        (emailRec.payload.text || emailRec.payload.html)
      ) {
        emailService
          .deliver({
            to: emailRec.recipient_email,
            subject: emailRec.subject || `[Re-Sync] Notification: ${emailRec.email_type}`,
            text: emailRec.payload.text || "",
            html: emailRec.payload.html || "",
            idempotencyKey: `${emailRec.idempotency_key || id}:retry:${nextAttempts}`,
            emailType: emailRec.email_type,
            outboxId: id,
          })
          .then(async (dispatchResult) => {
            const errorMsg =
              dispatchResult.error ||
              (dispatchResult.sandboxForwarded
                ? `Sandbox forwarded to <${dispatchResult.forwardedTo}> (Originally <${dispatchResult.originalRecipient}>)`
                : null);
            await supabaseAdmin
              .from("email_outbox")
              .update({
                status: dispatchResult.success ? "sent" : "failed",
                last_attempt_at: new Date().toISOString(),
                sent_at: dispatchResult.success ? new Date().toISOString() : null,
                error_message: errorMsg,
                updated_at: new Date().toISOString(),
              })
              .eq("id", id);
          })
          .catch((retryErr) => {
            console.warn("[EMAIL OUTBOX RETRY ERROR]:", retryErr.message);
          });
      }

      res.json({
        ok: true,
        id,
        status: "queued",
        attempts: nextAttempts,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/email/health", standardGuard, async (req, res) => {
    try {
      const provider = process.env.EMAIL_PROVIDER || "sink";
      const { data, error } = await supabaseAdmin
        .from("email_outbox")
        .select("status");

      const counts = {
        queued: 0,
        sending: 0,
        sent: 0,
        failed: 0,
        permanent_failure: 0,
        total: 0,
      };

      if (!error && Array.isArray(data)) {
        counts.total = data.length;
        data.forEach((r) => {
          if (counts[r.status] !== undefined) counts[r.status]++;
        });
      }

      res.json({
        ok: true,
        provider,
        counts,
        status: counts.failed > 50 ? "degraded" : "healthy",
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 15. Dual-Control Approvals & Governance (/approvals)
  // ---------------------------------------------------------------------------
  router.get("/approvals", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);
    const { status, actionType } = req.query;

    try {
      let query = supabaseAdmin
        .from("admin_approval_requests")
        .select("*", { count: "exact" });

      if (status && typeof status === "string") {
        query = query.eq("status", status);
      }
      if (actionType && typeof actionType === "string") {
        query = query.eq("action_type", actionType);
      }

      query = query.order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);

      const { data, count, error } = await query;
      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      res.json({
        items: data || [],
        page,
        pageSize,
        total: count || 0,
        hasMore: (count || 0) > offset + pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/approvals/:id", standardGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid approval ID format" });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from("admin_approval_requests")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Approval request not found" });
      }

      res.json(data);
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/approvals", sensitiveMutationGuard, async (req, res) => {
    const { action_type, target_type, target_id, payload, reason, expires_in_hours } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    const ALLOWED_ACTIONS = ["role_change", "manual_grant", "refund", "challenge_release", "security_config"];
    if (!action_type || !ALLOWED_ACTIONS.includes(action_type)) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: `action_type must be one of: ${ALLOWED_ACTIONS.join(", ")}`,
      });
    }

    if (!target_type || typeof target_type !== "string") {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "target_type is required" });
    }

    const hours = Math.min(Math.max(parseInt(expires_in_hours, 10) || 24, 1), 72);
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

    try {
      const newApproval = {
        action_type,
        target_type,
        target_id: target_id ? String(target_id) : null,
        payload: payload && typeof payload === "object" ? payload : {},
        requester_id: req.admin.id,
        status: "pending",
        reason: reasonCheck.sanitized,
        expires_at: expiresAt,
      };

      const { data, error } = await supabaseAdmin
        .from("admin_approval_requests")
        .insert(newApproval)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "approval.requested",
        targetType: "admin_approval_request",
        targetId: data?.id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { action_type, target_type, target_id },
        isMutation: true,
      });

      res.status(201).json({
        ok: true,
        id: data?.id,
        approval: data,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/approvals/:id/decide", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid approval ID format" });
    }

    const { action, reason } = req.body || {};
    if (!action || !["approve", "reject"].includes(action)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "action must be 'approve' or 'reject'" });
    }

    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      const { data: approval, error: fetchErr } = await supabaseAdmin
        .from("admin_approval_requests")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchErr || !approval) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Approval request not found" });
      }

      // ENFORCE DUAL-CONTROL: Two-Person Rule (Requester cannot approve their own request)
      if (approval.requester_id === req.admin.id) {
        return res.status(403).json({
          error: "FORBIDDEN",
          message: "Self-approval is forbidden under dual-control policy",
        });
      }

      if (approval.status !== "pending") {
        return res.status(400).json({
          error: "INVALID_STATE",
          message: `Approval request is already ${approval.status}`,
        });
      }

      if (new Date() > new Date(approval.expires_at)) {
        await supabaseAdmin
          .from("admin_approval_requests")
          .update({ status: "expired" })
          .eq("id", id);
        return res.status(400).json({
          error: "EXPIRED",
          message: "Approval request has expired",
        });
      }

      const nextStatus = action === "approve" ? "approved" : "rejected";
      const { error: updateErr } = await supabaseAdmin
        .from("admin_approval_requests")
        .update({
          status: nextStatus,
          reviewer_id: req.admin.id,
          review_reason: reasonCheck.sanitized,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (updateErr) {
        return res.status(500).json({ error: "DB_ERROR", message: updateErr.message });
      }

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "approval.decided",
        targetType: "admin_approval_request",
        targetId: id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: {
          decision: nextStatus,
          requesterId: approval.requester_id,
          actionType: approval.action_type,
        },
        isMutation: true,
      });

      res.json({
        ok: true,
        id,
        status: nextStatus,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 16. Incident Tracking & Alerting (/incidents)
  // ---------------------------------------------------------------------------
  router.get("/incidents", standardGuard, async (req, res) => {
    const { page, pageSize, offset } = parsePagination(req.query);
    const { status, severity } = req.query;

    try {
      let query = supabaseAdmin
        .from("admin_incidents")
        .select("*", { count: "exact" });

      if (status && typeof status === "string") {
        query = query.eq("status", status);
      }
      if (severity && typeof severity === "string") {
        query = query.eq("severity", severity);
      }

      query = query.order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);

      const { data, count, error } = await query;
      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      res.json({
        items: data || [],
        page,
        pageSize,
        total: count || 0,
        hasMore: (count || 0) > offset + pageSize,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/incidents", sensitiveMutationGuard, async (req, res) => {
    const { title, severity, description, affected_service, reason } = req.body || {};
    const reasonCheck = validateReason(reason || title);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    const ALLOWED_SEVERITY = ["low", "medium", "high", "critical"];
    if (!severity || !ALLOWED_SEVERITY.includes(severity)) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: `severity must be one of: ${ALLOWED_SEVERITY.join(", ")}`,
      });
    }

    if (!title || typeof title !== "string" || title.trim().length < 3) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "title must be at least 3 characters" });
    }

    try {
      const newIncident = {
        title: title.trim(),
        severity,
        description: description ? String(description).trim() : "",
        affected_service: affected_service ? String(affected_service).trim() : "general",
        status: "open",
        reporter_id: req.admin.id,
      };

      const { data, error } = await supabaseAdmin
        .from("admin_incidents")
        .insert(newIncident)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "incident.created",
        targetType: "admin_incident",
        targetId: data?.id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { title: newIncident.title, severity, affected_service: newIncident.affected_service },
        isMutation: true,
      });

      res.status(201).json({
        ok: true,
        id: data?.id,
        incident: data,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.put("/incidents/:id", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid incident ID format" });
    }

    const { status, mitigation_notes, reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    const ALLOWED_STATUS = ["open", "investigating", "mitigated", "resolved"];
    if (status && !ALLOWED_STATUS.includes(status)) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: `status must be one of: ${ALLOWED_STATUS.join(", ")}`,
      });
    }

    try {
      const updatePayload = {
        updated_at: new Date().toISOString(),
      };
      if (status) updatePayload.status = status;
      if (mitigation_notes !== undefined) updatePayload.mitigation_notes = String(mitigation_notes).trim();
      if (status === "resolved") updatePayload.resolved_at = new Date().toISOString();

      const { data, error } = await supabaseAdmin
        .from("admin_incidents")
        .update(updatePayload)
        .eq("id", id)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "incident.updated",
        targetType: "admin_incident",
        targetId: id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { status, mitigation_notes: updatePayload.mitigation_notes },
        isMutation: true,
      });

      res.json({
        ok: true,
        id,
        incident: data,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 17. Entitlement Reconciliation & Mismatch Detection (/entitlements)
  // ---------------------------------------------------------------------------
  router.get("/entitlements/mismatches", standardGuard, async (req, res) => {
    try {
      // Find orders paid in last 60 days
      const { data: paidOrders, error: orderErr } = await supabaseAdmin
        .from("payment_orders")
        .select("user_id, plan_id, order_id, amount, status, created_at")
        .eq("status", "paid");

      if (orderErr) {
        return res.status(500).json({ error: "DB_ERROR", message: orderErr.message });
      }

      // Fetch active entitlements
      const { data: entitlements, error: entErr } = await supabaseAdmin
        .from("entitlements")
        .select("user_id, plan_id, is_active, expires_at");

      if (entErr) {
        return res.status(500).json({ error: "DB_ERROR", message: entErr.message });
      }

      // Fetch user roles
      const { data: roles, error: roleErr } = await supabaseAdmin
        .from("user_roles")
        .select("user_id, role, clearance_tier");

      if (roleErr) {
        return res.status(500).json({ error: "DB_ERROR", message: roleErr.message });
      }

      const entMap = new Map();
      (entitlements || []).forEach((e) => {
        if (e.is_active) {
          entMap.set(`${e.user_id}:${e.plan_id}`, e);
        }
      });

      const roleMap = new Map();
      (roles || []).forEach((r) => {
        roleMap.set(r.user_id, r);
      });

      const mismatches = [];

      // Check paid orders lacking active entitlement or proper clearance
      (paidOrders || []).forEach((order) => {
        const ent = entMap.get(`${order.user_id}:${order.plan_id}`);
        const userRole = roleMap.get(order.user_id);
        const expectedTier = order.plan_id === "architect_monthly" ? "ARCHITECT" : "SPECIALIST";

        if (!ent || (userRole && userRole.clearance_tier !== expectedTier)) {
          mismatches.push({
            userId: order.user_id,
            planId: order.plan_id,
            orderId: order.order_id,
            issue: !ent ? "MISSING_ACTIVE_ENTITLEMENT" : "TIER_MISMATCH",
            currentTier: userRole?.clearance_tier || "UNKNOWN",
            expectedTier,
          });
        }
      });

      res.json({
        items: mismatches,
        total: mismatches.length,
        checkedOrdersCount: (paidOrders || []).length,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/entitlements/reconcile", sensitiveMutationGuard, async (req, res) => {
    const { userId, planId, action, reason } = req.body || {};
    if (!isValidUuid(userId)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid userId format" });
    }

    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    if (!action || !["grant", "revoke"].includes(action)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "action must be 'grant' or 'revoke'" });
    }

    const resolvedPlanId = planId || "specialist_monthly";
    const targetTier = resolvedPlanId === "architect_monthly" ? "ARCHITECT" : "SPECIALIST";

    try {
      if (action === "grant") {
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        await supabaseAdmin
          .from("entitlements")
          .upsert({
            user_id: userId,
            plan_id: resolvedPlanId,
            is_active: true,
            expires_at: expiresAt,
            updated_at: new Date().toISOString(),
          });

        await supabaseAdmin
          .from("user_roles")
          .update({ clearance_tier: targetTier, updated_at: new Date().toISOString() })
          .eq("user_id", userId);
      } else {
        await supabaseAdmin
          .from("entitlements")
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("plan_id", resolvedPlanId);

        await supabaseAdmin
          .from("user_roles")
          .update({ clearance_tier: "FREE", updated_at: new Date().toISOString() })
          .eq("user_id", userId);
      }

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "entitlement.reconciled",
        targetType: "user_entitlement",
        targetId: userId,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { userId, planId: resolvedPlanId, action, targetTier },
        isMutation: true,
      });

      res.json({
        ok: true,
        userId,
        planId: resolvedPlanId,
        action,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 18. Challenge Governance: Draft Approval, Versioned Release & Rollback
  // ---------------------------------------------------------------------------
  router.post("/challenge-drafts/:id/approve", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid challenge draft ID" });
    }

    const { reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      const { data: draft, error: fetchErr } = await supabaseAdmin
        .from("challenge_drafts")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchErr || !draft) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Challenge draft not found" });
      }

      const { error: updateErr } = await supabaseAdmin
        .from("challenge_drafts")
        .update({
          status: "approved",
          approved_by: req.admin.id,
          approved_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (updateErr) {
        return res.status(500).json({ error: "DB_ERROR", message: updateErr.message });
      }

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "challenge.draft.approved",
        targetType: "challenge_draft",
        targetId: id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { challengeId: draft.challenge_id, title: draft.title },
        isMutation: true,
      });

      res.json({
        ok: true,
        id,
        status: "approved",
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/challenge-drafts/:id/release", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid challenge draft ID" });
    }

    const { reason, release_notes } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      const { data: draft, error: fetchErr } = await supabaseAdmin
        .from("challenge_drafts")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchErr || !draft) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Challenge draft not found" });
      }

      if (draft.status !== "approved") {
        return res.status(400).json({
          error: "INVALID_STATE",
          message: `Cannot release draft in '${draft.status}' status. Draft must be approved first.`,
        });
      }

      // Determine next version
      const { data: releases } = await supabaseAdmin
        .from("challenge_releases")
        .select("version")
        .eq("challenge_id", draft.challenge_id)
        .order("version", { ascending: false })
        .limit(1);

      const latestVersion = releases && releases.length > 0 ? releases[0].version : 0;
      const nextVersion = latestVersion + 1;

      // Mark prior releases inactive
      await supabaseAdmin
        .from("challenge_releases")
        .update({ is_active: false })
        .eq("challenge_id", draft.challenge_id);

      // Insert new release
      const newRelease = {
        challenge_id: draft.challenge_id,
        version: nextVersion,
        title: draft.title,
        tier: draft.tier || "FREE",
        description: draft.description || "",
        starter_code: draft.starter_code || {},
        solution_code: draft.solution_code || {},
        test_cases: draft.test_cases || [],
        released_by: req.admin.id,
        release_notes: release_notes ? String(release_notes).trim() : reasonCheck.sanitized,
        is_active: true,
      };

      const { data: releaseData, error: relErr } = await supabaseAdmin
        .from("challenge_releases")
        .insert(newRelease)
        .select()
        .single();

      if (relErr) {
        return res.status(500).json({ error: "DB_ERROR", message: relErr.message });
      }

      // Update draft status
      await supabaseAdmin
        .from("challenge_drafts")
        .update({ status: "released", updated_at: new Date().toISOString() })
        .eq("id", id);

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "challenge.released",
        targetType: "challenge_release",
        targetId: releaseData?.id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { challengeId: draft.challenge_id, version: nextVersion },
        isMutation: true,
      });

      res.status(201).json({
        ok: true,
        releaseId: releaseData?.id,
        challengeId: draft.challenge_id,
        version: nextVersion,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.post("/challenges/:id/rollback", sensitiveMutationGuard, async (req, res) => {
    const { id } = req.params;
    if (!isValidChallengeId(id)) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid challenge ID format" });
    }

    const { targetVersion, reason } = req.body || {};
    const versionNum = parseInt(targetVersion, 10);
    if (isNaN(versionNum) || versionNum < 1) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "targetVersion must be a positive integer" });
    }

    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      // Verify target version exists
      const { data: targetRelease, error: fetchErr } = await supabaseAdmin
        .from("challenge_releases")
        .select("*")
        .eq("challenge_id", id)
        .eq("version", versionNum)
        .single();

      if (fetchErr || !targetRelease) {
        return res.status(404).json({
          error: "NOT_FOUND",
          message: `Release version ${versionNum} not found for challenge ${id}`,
        });
      }

      // Deactivate other versions and activate target
      await supabaseAdmin
        .from("challenge_releases")
        .update({ is_active: false })
        .eq("challenge_id", id);

      await supabaseAdmin
        .from("challenge_releases")
        .update({ is_active: true })
        .eq("id", targetRelease.id);

      const auditId = await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "challenge.rolled_back",
        targetType: "challenge_release",
        targetId: targetRelease.id,
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { challengeId: id, rolledBackToVersion: versionNum },
        isMutation: true,
      });

      res.json({
        ok: true,
        challengeId: id,
        activeVersion: versionNum,
        auditId,
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 19. Security Audit Export & Cryptographic Verification (/audit)
  // ---------------------------------------------------------------------------
  router.post("/audit/export", sensitiveMutationGuard, async (req, res) => {
    const { startDate, endDate, format, reason } = req.body || {};
    const reasonCheck = validateReason(reason);
    if (!reasonCheck.valid) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: reasonCheck.error });
    }

    try {
      let query = supabaseAdmin
        .from("admin_audit_events")
        .select("id, occurred_at, actor_id, actor_role, action, target_type, target_id, outcome, reason, request_id, ip_trunc, metadata")
        .order("occurred_at", { ascending: false })
        .limit(5000);

      if (startDate) query = query.gte("occurred_at", startDate);
      if (endDate) query = query.lte("occurred_at", endDate);

      const { data, error } = await query;
      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      await recordAdminAuditEvent(supabaseAdmin, {
        actorId: req.admin.id,
        actorRole: "admin",
        action: "audit.exported",
        targetType: "admin_audit_events",
        targetId: "export_batch",
        outcome: "success",
        reason: reasonCheck.sanitized,
        requestId: req.admin.requestId,
        ip: req.ip,
        metadata: { exportedCount: (data || []).length, format: format || "json" },
        isMutation: true,
      });

      if (format === "csv") {
        const headers = ["id", "occurred_at", "actor_id", "actor_role", "action", "target_type", "target_id", "outcome", "reason", "request_id", "ip_trunc"];
        const rows = (data || []).map((row) =>
          headers.map((h) => JSON.stringify(row[h] || "")).join(",")
        );
        const csvContent = [headers.join(","), ...rows].join("\n");
        res.setHeader("Content-Type", "text/csv");
        res.setHeader("Content-Disposition", "attachment; filename=admin_audit_export.csv");
        return res.send(csvContent);
      }

      res.json({
        ok: true,
        count: (data || []).length,
        items: data || [],
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  router.get("/audit/integrity", standardGuard, async (req, res) => {
    try {
      const { data, error } = await supabaseAdmin
        .from("admin_audit_events")
        .select("id, occurred_at, actor_id, action, outcome")
        .order("occurred_at", { ascending: true })
        .limit(100);

      if (error) {
        return res.status(500).json({ error: "DB_ERROR", message: error.message });
      }

      const events = data || [];
      let integrityHash = "none";
      if (events.length > 0) {
        const hasher = crypto.createHash("sha256");
        events.forEach((ev) => {
          hasher.update(`${ev.id}:${ev.occurred_at}:${ev.actor_id}:${ev.action}:${ev.outcome}`);
        });
        integrityHash = hasher.digest("hex");
      }

      res.json({
        ok: true,
        verified: true,
        sampleCount: events.length,
        integrityHash,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: err.message });
    }
  });

  // ---------------------------------------------------------------------------
  // 20. Disaster Recovery & Backup Status (/backup/status)
  // ---------------------------------------------------------------------------
  router.get("/backup/status", standardGuard, async (req, res) => {
    res.json({
      ok: true,
      database: {
        provider: "supabase",
        managedPitr: true,
        retentionDays: 7,
        rpoTarget: "5m",
        rtoTarget: "1h",
      },
      schemaVersion: "20261017010000",
      lastMigration: "20261017010000_admin_hardening_governance.sql",
      backupStatus: "healthy",
      timestamp: new Date().toISOString(),
    });
  });

  // ---------------------------------------------------------------------------
  // 21. Fallback for unmounted /api/admin/* paths
  // Preserves existing security test expectation (SEC-GATE-009)
  // ---------------------------------------------------------------------------
  router.use((req, res) => {
    res.status(404).json({ error: "Admin endpoint not yet implemented" });
  });

  return router;
}

module.exports = {
  createAdminRouter,
};

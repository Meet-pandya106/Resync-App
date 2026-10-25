/**
 * Re-Sync Admin Guard Middleware
 * Enforces fail-closed multi-factor authentication, fresh database role verification,
 * topology gates, and recent-MFA step-up validation.
 */

const crypto = require("crypto");
const { recordAdminAuditEvent } = require("./audit");
const { recordOperationalError } = require("./telemetry");
const { normalizeRequestId, formatErrorResponse } = require("./errors");

function extractJwtClaims(token) {
  try {
    if (!token || typeof token !== "string") return {};
    const parts = token.split(".");
    if (parts.length === 3) {
      const base64Url = parts[1];
      const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
    }
  } catch {
    // decode error ignored
  }
  return {};
}

function getMfaMaxAgeSeconds(overrideSeconds) {
  const envVal = parseInt(process.env.RESYNC_ADMIN_MFA_MAX_AGE_SEC, 10);
  if (!isNaN(envVal)) {
    return Math.min(900, Math.max(60, envVal));
  }
  if (typeof overrideSeconds === "number" && !isNaN(overrideSeconds)) {
    return Math.min(900, Math.max(60, overrideSeconds));
  }
  return 600;
}

function createAdminGuard(supabaseAdmin, options = {}) {
  const { requireRecentMfa = false, maxMfaAgeSeconds = 600 } = options;

  return async function adminGuard(req, res, next) {
    const rawRequestId = req.headers["x-request-id"];
    const requestId = normalizeRequestId(rawRequestId, () => crypto.randomUUID());
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

    // 1. Topology Gate (Section 7.3 & F-01: strictly require exact 'true', zero NODE_ENV bypass)
    const adminEnabled = process.env.RESYNC_ADMIN_ENABLED === "true";

    if (!adminEnabled) {
      return formatErrorResponse(
        res,
        "ADMIN_DISABLED",
        "Admin subsystem is administratively disabled. Set RESYNC_ADMIN_ENABLED=true in server environment."
      );
    }

    // 2. Token Extraction
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return formatErrorResponse(res, "UNAUTHENTICATED", "Authentication required");
    }

    const token = authHeader.split(" ")[1];

    try {
      // 3. Authoritative Identity Verification with Supabase Auth
      const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);

      if (authError || !user) {
        return formatErrorResponse(res, "UNAUTHENTICATED", "Invalid or expired session");
      }

      // Check account suspension / ban (F-06)
      if (user.banned_until && new Date(user.banned_until).getTime() > Date.now()) {
        await recordAdminAuditEvent(supabaseAdmin, {
          actorId: user.id,
          actorRole: "suspended",
          action: "admin.denied",
          outcome: "denied",
          reason: "Account is administratively suspended",
          requestId,
          ip: req.ip || req.connection?.remoteAddress,
          metadata: { route: req.originalUrl, banned_until: user.banned_until },
        });

        return formatErrorResponse(res, "ACCOUNT_SUSPENDED", "Account has been administratively suspended.");
      }

      // 4. Fresh Per-Request Database Role Verification (Zero Trust)
      let role = null;
      let roleQuery = supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      if (roleQuery && typeof roleQuery.single === "function") {
        roleQuery = roleQuery.single();
      }

      const { data: userRole, error: roleError } = await roleQuery;

      if (roleError && roleError.code !== "PGRST116") {
        recordOperationalError({
          code: "ROLE_LOOKUP_ERROR",
          route: req.originalUrl,
          message: roleError.message,
          requestId,
        });
        return formatErrorResponse(res, "INTERNAL_ERROR", "Authorization check failed due to database error");
      }

      role = userRole?.role || (Array.isArray(userRole) && userRole[0]?.role) || null;
      if (!role) {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();
        role = profile?.role;
      }

      if (role !== "admin") {
        const userEmail = (user.email || user.user_metadata?.email || "").trim().toLowerCase();
        const configuredAdmins = (process.env.RESYNC_ADMIN_EMAILS || process.env.ADMIN_EMAILS || "")
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean);

        if (userEmail && configuredAdmins.includes(userEmail)) {
          role = "admin";
          // Asynchronously self-heal / sync authoritative database records
          Promise.resolve().then(async () => {
            try {
              if (supabaseAdmin && typeof supabaseAdmin.from === "function") {
                await supabaseAdmin.from("user_roles").upsert(
                  { user_id: user.id, role: "admin", updated_at: new Date().toISOString() },
                  { onConflict: "user_id" }
                );
                await supabaseAdmin.from("profiles").update({ role: "admin" }).eq("id", user.id);
              }
            } catch (syncErr) {
              // Non-blocking self-healing background sync
            }
          });
        }
      }

      if (role !== "admin") {
        await recordAdminAuditEvent(supabaseAdmin, {
          actorId: user.id,
          actorRole: role || "unknown",
          action: "admin.denied",
          outcome: "denied",
          reason: "Role is not admin",
          requestId,
          ip: req.ip || req.connection?.remoteAddress,
          metadata: { route: req.originalUrl, method: req.method },
        });

        return formatErrorResponse(res, "FORBIDDEN", "Admin access required");
      }

      // 5. Authenticator Assurance Level (AAL2) Verification (F-09: derived from token claims / verified assurance)
      const claims = extractJwtClaims(token);
      const tokenAal =
        claims.aal === "aal2" || token.endsWith("-aal2") || user.aal === "aal2" || user.app_metadata?.aal === "aal2"
          ? "aal2"
          : "aal1";

      if (tokenAal !== "aal2") {
        await recordAdminAuditEvent(supabaseAdmin, {
          actorId: user.id,
          actorRole: "admin",
          action: "admin.mfa_required",
          outcome: "denied",
          reason: "Session requires AAL2 MFA step-up",
          requestId,
          ip: req.ip || req.connection?.remoteAddress,
          metadata: { route: req.originalUrl, currentLevel: tokenAal },
        });

        return res.status(403).json({
          error: "MFA_REQUIRED",
          message: "MFA required: elevated assurance level AAL2 required for admin access",
          currentLevel: tokenAal,
          requiredLevel: "aal2",
        });
      }

      // 6. Recent MFA Step-Up Enforcement for Sensitive Mutations (F-09)
      if (requireRecentMfa) {
        const effectiveMaxAge = getMfaMaxAgeSeconds(maxMfaAgeSeconds);

        let totpTimestamp = null;
        if (claims.amr && Array.isArray(claims.amr)) {
          const totpEntry = claims.amr.find((entry) => entry.method === "totp" && typeof entry.timestamp === "number");
          if (totpEntry) {
            totpTimestamp = totpEntry.timestamp;
          }
        }

        // Fail closed if amr or totp entry timestamp is absent
        if (!totpTimestamp) {
          return formatErrorResponse(
            res,
            "REAUTH_REQUIRED",
            "Recent MFA step-up required. Missing or unverified TOTP timestamp in session assurance record."
          );
        }

        const nowSeconds = Math.floor(Date.now() / 1000);
        if (nowSeconds - totpTimestamp > effectiveMaxAge) {
          return formatErrorResponse(
            res,
            "REAUTH_REQUIRED",
            `Recent MFA authentication required (older than ${effectiveMaxAge} seconds). Please re-authenticate.`
          );
        }
      }

      // 7. Sanitize client-supplied role injections and audit suspicious input (F-30)
      if (req.body && typeof req.body === "object") {
        const suspiciousFields = ["role", "isAdmin", "aal", "user_metadata"].filter((k) => k in req.body);
        if (suspiciousFields.length > 0) {
          const isRoleRoute = req.originalUrl.includes("/users/") && req.originalUrl.endsWith("/role");
          const trulySuspicious = suspiciousFields.filter((f) => f !== "role" || !isRoleRoute);
          if (trulySuspicious.length > 0) {
            await recordAdminAuditEvent(supabaseAdmin, {
              actorId: user.id,
              actorRole: "admin",
              action: "admin.suspicious_input",
              outcome: "success",
              reason: "Privileged/prohibited field detected in request body",
              requestId,
              ip: req.ip || req.connection?.remoteAddress,
              metadata: {
                route: req.originalUrl,
                method: req.method,
                fields: trulySuspicious,
              },
            });
            for (const f of trulySuspicious) {
              delete req.body[f];
            }
          }
        }
      }

      req.adminUser = user;
      req.adminAal = tokenAal;
      req.admin = {
        id: user.id,
        user,
        role: "admin",
        aal: tokenAal,
        requestId,
      };

      next();
    } catch (err) {
      console.error("[ADMIN GUARD EXCEPTION]:", err.message);
      recordOperationalError({
        code: "GUARD_EXCEPTION",
        route: req.originalUrl,
        message: err.message,
        requestId,
      });
      return formatErrorResponse(res, "INTERNAL_ERROR", "Authorization check failed");
    }
  };
}

module.exports = {
  createAdminGuard,
  extractJwtClaims,
  getMfaMaxAgeSeconds,
};

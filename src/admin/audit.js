/**
 * Re-Sync Admin Audit Logger
 * Writes immutable operational records to public.admin_audit_events.
 */

const { truncateIp, redactObject } = require("./redaction");

/**
 * Records an administrative audit event in the database.
 * If the write fails on a mutation action, it throws an error to prevent silent un-audited changes.
 */
async function recordAdminAuditEvent(supabaseAdmin, {
  actorId,
  actorRole = "admin",
  action,
  targetType = null,
  targetId = null,
  outcome = "success",
  reason = null,
  requestId = null,
  ip = null,
  metadata = {},
  isMutation = false,
}) {
  const sanitizedMetadata = redactObject(metadata);
  const ipTrunc = truncateIp(ip);

  try {
    let query = supabaseAdmin
      .from("admin_audit_events")
      .insert({
        actor_id: actorId,
        actor_role: actorRole,
        action,
        target_type: targetType,
        target_id: targetId,
        outcome,
        reason,
        request_id: requestId,
        ip_trunc: ipTrunc,
        metadata: sanitizedMetadata,
      });

    if (query && typeof query.select === "function") {
      query = query.select("id").single();
    }

    const { data, error } = await query;

    if (error) {
      console.error("[ADMIN AUDIT WRITE ERROR]:", error.message);
      if (isMutation) {
        throw new Error(`Audit recording failed: ${error.message}. Mutation aborted.`);
      }
      return null;
    }

    return data?.id || null;
  } catch (err) {
    console.error("[ADMIN AUDIT EXCEPTION]:", err.message);
    if (isMutation) {
      throw err;
    }
    return null;
  }
}

module.exports = {
  recordAdminAuditEvent,
};

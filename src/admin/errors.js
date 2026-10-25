/**
 * Re-Sync Admin Canonical Error Codes and Response Envelope Utilities
 * Aligned with AGENT.md Section 11 and AGENT_ADMIN_REMEDIATION.md F-12.
 */

const ADMIN_ERRORS = {
  UNAUTHENTICATED: { code: "UNAUTHENTICATED", status: 401 },
  FORBIDDEN: { code: "FORBIDDEN", status: 403 },
  MFA_REQUIRED: { code: "MFA_REQUIRED", status: 403 },
  REAUTH_REQUIRED: { code: "REAUTH_REQUIRED", status: 403 },
  ACCOUNT_SUSPENDED: { code: "ACCOUNT_SUSPENDED", status: 403 },
  ADMIN_DISABLED: { code: "ADMIN_DISABLED", status: 503 },
  VALIDATION_ERROR: { code: "VALIDATION_ERROR", status: 400 },
  NOT_FOUND: { code: "NOT_FOUND", status: 404 },
  CONFLICT: { code: "CONFLICT", status: 409 },
  TARGET_MFA_NOT_ENROLLED: { code: "TARGET_MFA_NOT_ENROLLED", status: 409 },
  RATE_LIMITED: { code: "RATE_LIMITED", status: 429 },
  UNSUPPORTED_MEDIA_TYPE: { code: "UNSUPPORTED_MEDIA_TYPE", status: 415 },
  PAYLOAD_TOO_LARGE: { code: "PAYLOAD_TOO_LARGE", status: 413 },
  AUDIT_WRITE_FAILED: { code: "AUDIT_WRITE_FAILED", status: 500 },
  UPSTREAM_UNAVAILABLE: { code: "UPSTREAM_UNAVAILABLE", status: 503 },
  UNAVAILABLE: { code: "UNAVAILABLE", status: 501 },
  INTERNAL_ERROR: { code: "INTERNAL_ERROR", status: 500 },
};

/**
 * Validates and normalizes request ID to prevent log injection.
 * Allowed: ^[A-Za-z0-9._-]{8,64}$
 */
function normalizeRequestId(inboundId, fallbackGenerator) {
  if (inboundId && typeof inboundId === "string" && /^[A-Za-z0-9._-]{8,64}$/.test(inboundId)) {
    return inboundId;
  }
  return typeof fallbackGenerator === "function" ? fallbackGenerator() : null;
}

/**
 * Formats a standardized admin error response.
 */
function formatErrorResponse(res, errorKey, message, details = null) {
  const spec = ADMIN_ERRORS[errorKey] || ADMIN_ERRORS.INTERNAL_ERROR;
  const body = {
    error: spec.code,
    message: message || spec.code,
  };
  if (details !== null && details !== undefined) {
    body.details = details;
  }
  return res.status(spec.status).json(body);
}

module.exports = {
  ADMIN_ERRORS,
  normalizeRequestId,
  formatErrorResponse,
};

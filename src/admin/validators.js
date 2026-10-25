/**
 * Re-Sync Admin Input Validators & Schema Guards
 * Enforces strict allowlisting, parameter typing, and rejection of unknown fields.
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CHALLENGE_ID_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function isValidUuid(id) {
  return typeof id === "string" && UUID_REGEX.test(id);
}

function isValidChallengeId(id) {
  return typeof id === "string" && id.length <= 64 && CHALLENGE_ID_REGEX.test(id);
}

function validateReason(reason) {
  if (typeof reason !== "string") {
    return { valid: false, error: "Reason must be a text string" };
  }
  const trimmed = reason.trim();
  if (trimmed.length < 5 || trimmed.length > 300) {
    return { valid: false, error: "Reason must be between 5 and 300 characters" };
  }
  return { valid: true, sanitized: trimmed };
}

function parsePagination(query) {
  let page = parseInt(query.page, 10);
  let pageSize = parseInt(query.pageSize, 10);

  if (isNaN(page) || page < 1) page = 1;
  if (isNaN(pageSize) || pageSize < 1) pageSize = 25;
  if (pageSize > 100) pageSize = 100; // Hard clamp at 100 rows per page

  return { page, pageSize, offset: (page - 1) * pageSize };
}

function validateAllowlist(body, allowedFields) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: "Request body must be a JSON object" };
  }

  const extraFields = Object.keys(body).filter((k) => !allowedFields.includes(k));
  if (extraFields.length > 0) {
    return {
      valid: false,
      error: `Unknown or unauthorized field(s) in payload: ${extraFields.join(", ")}`,
    };
  }

  return { valid: true };
}

module.exports = {
  isValidUuid,
  isValidChallengeId,
  validateReason,
  parsePagination,
  validateAllowlist,
  UUID_REGEX,
  CHALLENGE_ID_REGEX,
};

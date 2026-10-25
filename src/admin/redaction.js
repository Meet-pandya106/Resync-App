/**
 * Re-Sync Admin Redaction & Secret Masking Utilities
 * Enforces zero secret leakage across all administrative responses and logs.
 */

const SENSITIVE_PATTERNS = [
  /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/g, // JWTs
  /sk-or-v1-[a-zA-Z0-9]{32,}/g,                                        // OpenRouter keys
  /rzp_(?:live|test)_[a-zA-Z0-9]{14,}/g,                               // Razorpay key IDs
  /[a-zA-Z0-9]{24,40}/g,                                               // Generic API secrets
];

/**
 * Masks an email address: e.g. "developer@example.com" -> "d***r@example.com"
 */
function maskEmail(email) {
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return "anonymous@domain";
  }
  const [local, domain] = email.split("@");
  if (local.length <= 2) {
    return `${local[0]}*@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

/**
 * Truncates an IP address for privacy compliance (IPv4 /24, IPv6 /48).
 * Handles loopback, mapped IPv4 (::ffff:x.x.x.x), and neutralizes garbage/non-IP strings.
 */
function truncateIp(ip) {
  if (!ip || typeof ip !== "string") return "unknown";
  const trimmed = ip.trim();
  if (!trimmed) return "unknown";

  // Check for local loopback
  if (trimmed === "127.0.0.1" || trimmed === "::1" || trimmed === "localhost") {
    return "local";
  }

  // Handle IPv4-mapped IPv6 (::ffff:192.168.1.50)
  if (trimmed.startsWith("::ffff:")) {
    const v4Part = trimmed.slice(7);
    const parts = v4Part.split(".");
    if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p) && Number(p) >= 0 && Number(p) <= 255)) {
      return `::ffff:${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
    return "unknown";
  }

  // IPv4: keep first 3 octets (e.g. 192.168.1.0)
  if (trimmed.includes(".") && !trimmed.includes(":")) {
    const parts = trimmed.split(".");
    if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p) && Number(p) >= 0 && Number(p) <= 255)) {
      if (parts[0] === "127") return "local";
      return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
    return "unknown";
  }

  // IPv6: keep first 3 16-bit blocks (/48)
  if (trimmed.includes(":")) {
    // Basic validation of hex colon characters
    if (!/^[0-9a-fA-F:]+$/.test(trimmed)) return "unknown";
    const parts = trimmed.split(":").filter(Boolean);
    if (parts.length >= 3) {
      return `${parts[0]}:${parts[1]}:${parts[2]}::`;
    }
    if (parts.length > 0) {
      return `${parts[0]}::`;
    }
    return "unknown";
  }

  return "unknown";
}

/**
 * Deeply scrubs any object, array, or string of sensitive credentials.
 */
function redactObject(obj, depth = 0) {
  if (depth > 6 || obj === null || obj === undefined) return obj;

  if (typeof obj === "string") {
    // Check for common secret tokens and headers
    if (obj.startsWith("Bearer ") && obj.length > 20) {
      return "Bearer [REDACTED_TOKEN]";
    }
    if (/eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/.test(obj)) {
      return "[REDACTED_JWT]";
    }
    if (/sk-or-v1-[a-zA-Z0-9]{20,}/.test(obj)) {
      return "[REDACTED_KEY]";
    }
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => redactObject(item, depth + 1));
  }

  if (typeof obj === "object") {
    const sanitized = {};
    const BLOCKED_KEYS = new Set([
      "password",
      "password_hash",
      "secret",
      "token",
      "raw_token",
      "access_token",
      "refresh_token",
      "service_role_key",
      "api_key",
      "signature",
      "key_secret",
      "webhook_secret",
      "solution",
      "hidden_tests",
      "authorization",
    ]);

    for (const [key, value] of Object.entries(obj)) {
      const lowerKey = key.toLowerCase();
      if (BLOCKED_KEYS.has(lowerKey)) {
        sanitized[key] = "[REDACTED]";
      } else if (lowerKey === "email") {
        sanitized[key] = maskEmail(value);
      } else {
        sanitized[key] = redactObject(value, depth + 1);
      }
    }
    return sanitized;
  }

  return obj;
}

module.exports = {
  maskEmail,
  truncateIp,
  redactObject,
};

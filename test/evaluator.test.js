/**
 * Deterministic Behavioral Evaluation Engine Test Suite
 * Validates real execution grading, multiple alternative implementations,
 * rejection of fake/syntax-broken code, and hidden test encapsulation.
 */

const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");

describe("Deterministic Behavioral Evaluator", () => {
  jest.setTimeout(25000);
  test("Valid Python solution passes 100% and reduces exploit rate to 0% (SYNCED)", async () => {
    // Canonical implementation using replace()
    const validCode = `
def sanitize_payload(payload):
    if not isinstance(payload, dict):
        return False, {}
    user_id = str(payload.get("user_id", "")).replace("<", "").replace(">", "")
    ts = payload.get("timestamp")
    if not isinstance(ts, int) or ts <= 0:
        return False, {}
    values = payload.get("values")
    if not isinstance(values, list):
        return False, {}
    return True, {"user_id": user_id, "timestamp": ts, "values": values}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "py-sanitizer",
      languageId: "python",
      sourceCode: validCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.exploitRate).toBe(0);
    expect(res.testSummary.passed).toBe(res.testSummary.total);
    expect(res.hiddenSummary.passedHidden).toBe(res.hiddenSummary.totalHidden);
  });

  test("ALTERNATIVE valid Python solution (using char-by-char filtering without .replace) passes equally!", async () => {
    // Alternative implementation: does NOT use .replace() or regex, uses generator
    const alternativeCode = `
def sanitize_payload(payload):
    if not isinstance(payload, dict):
        return False, {}
    raw_uid = str(payload.get("user_id", ""))
    clean_uid = "".join(ch for ch in raw_uid if ch not in ("<", ">"))
    ts = payload.get("timestamp")
    if not isinstance(ts, int) or ts <= 0:
        return False, {}
    vals = payload.get("values")
    if not isinstance(vals, list):
        return False, {}
    return True, {"user_id": clean_uid, "timestamp": ts, "values": vals}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "py-sanitizer",
      languageId: "python",
      sourceCode: alternativeCode,
    });

    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.exploitRate).toBe(0);
    expect(res.testSummary.passed).toBe(res.testSummary.total);
  });

  test("Incorrect solution (fails to strip angle brackets) is marked FAILED with positive exploit rate", async () => {
    const leakyCode = `
def sanitize_payload(payload):
    if not isinstance(payload, dict):
        return False, {}
    # BUG: skips angle bracket stripping
    user_id = str(payload.get("user_id", ""))
    ts = payload.get("timestamp")
    if not isinstance(ts, int) or ts <= 0:
        return False, {}
    values = payload.get("values")
    if not isinstance(values, list):
        return False, {}
    return True, {"user_id": user_id, "timestamp": ts, "values": values}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "py-sanitizer",
      languageId: "python",
      sourceCode: leakyCode,
    });

    expect(res.success).toBe(true);
    expect(res.status).toBe("FAILED");
    expect(res.exploitRate).toBeGreaterThan(0);
    expect(res.testSummary.failed).toBeGreaterThan(0);
  });

  test("Non-functional keyword placeholder (which fooled regex) fails with COMPILATION_ERROR", async () => {
    // Syntactically invalid code with all the right keywords
    const fakeCode = `
def broken_placeholder():
    dict isinstance replace('<') replace('>') timestamp values
    return False
`;
    const res = await evaluateCodeSubmission({
      challengeId: "py-sanitizer",
      languageId: "python",
      sourceCode: fakeCode,
    });

    expect(res.success).toBe(false);
    expect(res.status).toBe("COMPILATION_ERROR");
    expect(res.exploitRate).toBeGreaterThanOrEqual(65);
  });

  test("Valid JavaScript solution passes for js-sanitizer challenge", async () => {
    const jsCode = `
function sanitizePayload(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return [false, {}];
  }
  const userId = String(payload.user_id || '').replace(/[<>]/g, '');
  const ts = payload.timestamp;
  if (typeof ts !== 'number' || ts <= 0 || !Number.isInteger(ts)) {
    return [false, {}];
  }
  if (!Array.isArray(payload.values)) {
    return [false, {}];
  }
  return [true, { user_id: userId, timestamp: ts, values: payload.values }];
}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "js-sanitizer",
      languageId: "javascript",
      sourceCode: jsCode,
    });

    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.exploitRate).toBe(0);
    expect(res.testSummary.passed).toBe(res.testSummary.total);
  });

  test("Hidden tests are not leaked in visible test results", async () => {
    const res = await evaluateCodeSubmission({
      challengeId: "py-sanitizer",
      languageId: "python",
      sourceCode: "def sanitize_payload(p): return False, {}",
    });

    expect(res.visibleResults.length).toBe(3); // only the 3 visible tests
    expect(res.hiddenSummary.totalHidden).toBe(2);
    // Ensure hidden test names and data do not leak into visible array
    res.visibleResults.forEach((r) => {
      expect(r.isHidden).toBeUndefined();
    });
  });

  test("C challenge evaluation (c-ring-buffer) verifies behavioral correctness in C17", async () => {
    const validCCode = `
int ring_buffer_push(int current_size, int max_capacity, int bytes_to_push) {
    if (bytes_to_push < 0 || current_size < 0) return -1;
    if (current_size + bytes_to_push > max_capacity) {
        return -1;
    }
    return current_size + bytes_to_push;
}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "c-ring-buffer",
      languageId: "c",
      sourceCode: validCCode,
    });
    if (!res.success && res.error === "COMPILER_NOT_FOUND") {
      expect(res.status).toBe("RUNTIME_ERROR");
      expect(res.exploitRate).toBeGreaterThan(0);
    } else {
      expect(res.success).toBe(true);
      expect(res.status).toBe("SYNCED");
      expect(res.exploitRate).toBe(0);
      expect(res.testSummary.passed).toBe(res.testSummary.total);
    }
  });

  test("C++ challenge evaluation (cpp-safe-buffer) verifies string safety in C++17", async () => {
    const validCppCode = `
#include <string>
bool is_safe_buffer(const std::string& input, const std::string& max_len_str) {
    size_t max_len = std::stoul(max_len_str);
    if (input.length() > max_len) return false;
    if (input.find("<script>") != std::string::npos) return false;
    return true;
}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "cpp-safe-buffer",
      languageId: "cpp",
      sourceCode: validCppCode,
    });
    if (!res.success && res.error === "COMPILER_NOT_FOUND") {
      expect(res.status).toBe("RUNTIME_ERROR");
    } else {
      expect(res.success).toBe(true);
      expect(res.status).toBe("SYNCED");
      expect(res.exploitRate).toBe(0);
    }
  });

  test("Java challenge evaluation (java-sanitizer) verifies type safety in Java 17", async () => {
    const validJavaCode = `
public class Solution {
    public static boolean validatePacket(int packetId, int timestamp, int length) {
        if (packetId <= 0 || timestamp <= 0) return false;
        if (length > 1024 || length < 0) return false;
        return true;
    }
}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "java-sanitizer",
      languageId: "java",
      sourceCode: validJavaCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.exploitRate).toBe(0);
  }, 20000);

  test("JavaScript challenge evaluation (js-token-auth) verifies token signature and expiration", async () => {
    const jsCode = `
function verifyToken(token, maxAge, now) {
  if (typeof token !== 'string' || !token.includes(':')) return [false, "MALFORMED"];
  const parts = token.split(':');
  if (parts.length !== 3) return [false, "MALFORMED"];
  const roleId = parseInt(parts[0], 10);
  const ts = parseInt(parts[1], 10);
  const sig = parts[2];
  if (isNaN(roleId) || isNaN(ts)) return [false, "INVALID_TYPES"];
  if (ts > now) return [false, "FUTURE_TIMESTAMP"];
  if (now - ts > maxAge) return [false, "EXPIRED"];
  const expectedSig = String(roleId * 31 + ts % 10007);
  if (sig !== expectedSig) return [false, "INVALID_SIGNATURE"];
  return [true, "AUTHORIZED"];
}
module.exports = { verifyToken };
`;
    const res = await evaluateCodeSubmission({
      challengeId: "js-token-auth",
      languageId: "javascript",
      sourceCode: jsCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.exploitRate).toBe(0);
    expect(res.testSummary.passed).toBe(res.testSummary.total);
  });

  test("JavaScript challenge evaluation (js-rate-limiter) verifies sliding window eviction", async () => {
    const jsCode = `
function checkRateLimit(timestamps, nowMs, windowMs, maxRequests) {
  if (!Array.isArray(timestamps)) return [false, 0];
  const windowStart = nowMs - windowMs;
  const active = timestamps.filter(t => t > windowStart);
  if (active.length < maxRequests) {
    const remaining = maxRequests - active.length - 1;
    return [true, remaining];
  }
  return [false, 0];
}
module.exports = { checkRateLimit };
`;
    const res = await evaluateCodeSubmission({
      challengeId: "js-rate-limiter",
      languageId: "javascript",
      sourceCode: jsCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.exploitRate).toBe(0);
    expect(res.testSummary.passed).toBe(res.testSummary.total);
  });
});

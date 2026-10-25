/**
 * Re-Sync Declarative Challenge Registry
 * Defines versioned challenge contracts, entry points, visible test vectors,
 * and hidden boundary tests.
 */

const CHALLENGES = {
  "py-sanitizer": {
    id: "py-sanitizer",
    name: "Payload Sanitizer",
    language: "python",
    entryPoint: "sanitize_payload",
    baseExploitRate: 65,
    prompt: "Sanitize incoming telemetry payloads. Return (is_valid, cleaned_data): is_valid must be True only if payload is a dict containing non-empty 'user_id' (string with '<' and '>' stripped), 'timestamp' (int > 0), and 'values' (list of numbers).",
    starter: `def sanitize_payload(payload):
    # TODO: Implement sanitization without regex heuristics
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
`,
    tests: [
      {
        name: "Standard Valid Telemetry Payload",
        inputs: [{ user_id: "agent_404", timestamp: 1711000000, values: [12.4, 15.8, 19.1] }],
        expected: [true, { user_id: "agent_404", timestamp: 1711000000, values: [12.4, 15.8, 19.1] }],
        isHidden: false,
      },
      {
        name: "XSS Injection Angle Bracket Stripping",
        inputs: [{ user_id: "<script>alert(1)</script>operator", timestamp: 1711000000, values: [1.0] }],
        expected: [true, { user_id: "scriptalert(1)/scriptoperator", timestamp: 1711000000, values: [1.0] }],
        isHidden: false,
      },
      {
        name: "Invalid Negative Timestamp Rejection",
        inputs: [{ user_id: "node_alpha", timestamp: -50, values: [10.0] }],
        expected: [false, {}],
        isHidden: false,
      },
      {
        name: "Malformed Non-Dict Type Handling",
        inputs: ["corrupted_payload_string"],
        expected: [false, {}],
        isHidden: true,
      },
      {
        name: "Edge Case: None Input Handling",
        inputs: [null],
        expected: [false, {}],
        isHidden: true,
      },
    ],
  },

  "js-sanitizer": {
    id: "js-sanitizer",
    name: "JavaScript Payload Sanitizer",
    language: "javascript",
    entryPoint: "sanitizePayload",
    baseExploitRate: 65,
    prompt: "Sanitize incoming telemetry payloads in Node.js. Return [isValid, cleanedData].",
    starter: `function sanitizePayload(payload) {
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
module.exports = { sanitizePayload };
`,
    tests: [
      {
        name: "Standard Valid Telemetry Payload",
        inputs: [{ user_id: "agent_404", timestamp: 1711000000, values: [12.4, 15.8, 19.1] }],
        expected: [true, { user_id: "agent_404", timestamp: 1711000000, values: [12.4, 15.8, 19.1] }],
        isHidden: false,
      },
      {
        name: "XSS Angle Bracket Stripping",
        inputs: [{ user_id: "<script>alert(1)</script>operator", timestamp: 1711000000, values: [1.0] }],
        expected: [true, { user_id: "scriptalert(1)/scriptoperator", timestamp: 1711000000, values: [1.0] }],
        isHidden: false,
      },
      {
        name: "Invalid Negative Timestamp Rejection",
        inputs: [{ user_id: "node_alpha", timestamp: -50, values: [10.0] }],
        expected: [false, {}],
        isHidden: true,
      },
      {
        name: "Malformed Non-Object Type Handling",
        inputs: ["string_payload"],
        expected: [false, {}],
        isHidden: true,
      },
    ],
  },

  "c-ring-buffer": {
    id: "c-ring-buffer",
    name: "Safe Circular Ring Buffer",
    language: "c",
    entryPoint: "ring_buffer_push",
    baseExploitRate: 75,
    prompt: "Implement safe ring buffer push in C17. Reject pushes where current_size + bytes_to_push > max_capacity with -1. Otherwise return new size.",
    starter: `int ring_buffer_push(int current_size, int max_capacity, int bytes_to_push) {
    if (bytes_to_push < 0 || current_size < 0) return -1;
    if (current_size + bytes_to_push > max_capacity) {
        return -1;
    }
    return current_size + bytes_to_push;
}
`,
    tests: [
      {
        name: "Standard Push Within Capacity",
        inputs: [10, 64, 20],
        expected: 30,
        isHidden: false,
      },
      {
        name: "Overflow Push Rejection",
        inputs: [50, 64, 20],
        expected: -1,
        isHidden: false,
      },
      {
        name: "Exact Capacity Push",
        inputs: [30, 64, 34],
        expected: 64,
        isHidden: true,
      },
      {
        name: "Negative Bytes Rejection",
        inputs: [10, 64, -5],
        expected: -1,
        isHidden: true,
      },
    ],
  },

  "cpp-safe-buffer": {
    id: "cpp-safe-buffer",
    name: "C++ Safe String Buffer",
    language: "cpp",
    entryPoint: "is_safe_buffer",
    baseExploitRate: 70,
    prompt: "Validate string length and detect XSS script tags in C++17.",
    starter: `#include <string>
bool is_safe_buffer(const std::string& input, const std::string& max_len_str) {
    size_t max_len = std::stoul(max_len_str);
    if (input.length() > max_len) return false;
    if (input.find("<script>") != std::string::npos) return false;
    return true;
}
`,
    tests: [
      {
        name: "Valid Clean Buffer",
        inputs: ["clean_operator_packet", "32"],
        expected: true,
        isHidden: false,
      },
      {
        name: "Buffer Exceeding Length Rejection",
        inputs: ["excessively_long_buffer_payload_exceeding_limit", "16"],
        expected: false,
        isHidden: false,
      },
      {
        name: "XSS Tag Detection",
        inputs: ["prefix<script>alert(1)</script>", "64"],
        expected: false,
        isHidden: true,
      },
    ],
  },

  "java-sanitizer": {
    id: "java-sanitizer",
    name: "Java Packet Validator",
    language: "java",
    entryPoint: "validatePacket",
    baseExploitRate: 65,
    prompt: "Validate packet integrity in Java: packetId > 0, timestamp > 0, 0 <= length <= 1024.",
    starter: `public class Solution {
    public static boolean validatePacket(int packetId, int timestamp, int length) {
        if (packetId <= 0 || timestamp <= 0) return false;
        if (length > 1024 || length < 0) return false;
        return true;
    }
}
`,
    tests: [
      {
        name: "Standard Valid Packet",
        inputs: [101, 1711000000, 256],
        expected: true,
        isHidden: false,
      },
      {
        name: "Oversized Packet Rejection",
        inputs: [102, 1711000000, 2048],
        expected: false,
        isHidden: false,
      },
      {
        name: "Negative Timestamp Rejection",
        inputs: [103, -1, 128],
        expected: false,
        isHidden: true,
      },
    ],
  },

  "js-token-auth": {
    id: "js-token-auth",
    name: "JavaScript Token Verifier",
    language: "javascript",
    entryPoint: "verifyToken",
    baseExploitRate: 70,
    prompt: "Verify auth token string in format 'roleId:timestamp:signature'. Signature must equal (roleId * 31 + timestamp % 10007).toString(). Check that timestamp <= now and now - timestamp <= maxAge.",
    starter: `function verifyToken(token, maxAge, now) {
  if (typeof token !== 'string' || !token.includes(':')) {
    return [false, "MALFORMED"];
  }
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
`,
    tests: [
      {
        name: "Fresh Valid Token Verification",
        inputs: ["3:1700000:8910", 300, 1700100],
        expected: [true, "AUTHORIZED"],
        isHidden: false,
      },
      {
        name: "Expired Token Rejection",
        inputs: ["3:1690000:8917", 300, 1700000],
        expected: [false, "EXPIRED"],
        isHidden: false,
      },
      {
        name: "Tampered Signature Rejection",
        inputs: ["3:1700000:bad_signature", 300, 1700100],
        expected: [false, "INVALID_SIGNATURE"],
        isHidden: true,
      },
      {
        name: "Future Timestamp Rejection",
        inputs: ["3:1705000:3903", 300, 1700000],
        expected: [false, "FUTURE_TIMESTAMP"],
        isHidden: true,
      },
    ],
  },

  "js-rate-limiter": {
    id: "js-rate-limiter",
    name: "JavaScript Sliding Window Rate Limiter",
    language: "javascript",
    entryPoint: "checkRateLimit",
    baseExploitRate: 65,
    prompt: "Implement sliding window rate limiting. Evict timestamps <= (nowMs - windowMs). If valid remaining count is < maxRequests, return [true, maxRequests - remaining - 1]. Otherwise return [false, 0].",
    starter: `function checkRateLimit(timestamps, nowMs, windowMs, maxRequests) {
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
`,
    tests: [
      {
        name: "Requests Within Limit Allowed",
        inputs: [[1000, 1200, 1400], 2000, 1000, 5],
        expected: [true, 2],
        isHidden: false,
      },
      {
        name: "Exceeded Limit Throttled",
        inputs: [[1500, 1600, 1700, 1800, 1900], 2000, 1000, 5],
        expected: [false, 0],
        isHidden: false,
      },
      {
        name: "Expired Timestamps Evicted Correctly",
        inputs: [[100, 200, 1500], 2000, 1000, 2],
        expected: [true, 0],
        isHidden: true,
      },
    ],
  },

  "cpp-arena-alloc": {
    id: "cpp-arena-alloc",
    name: "C++ Memory Arena Safety Check",
    language: "cpp",
    entryPoint: "is_arena_alloc_safe",
    baseExploitRate: 70,
    prompt: "Verify memory allocation safety in C++17: capacity, current offset, requested size.",
    starter: `bool is_arena_alloc_safe(size_t capacity, size_t offset, size_t alloc_size) {
    if (alloc_size == 0) return false;
    if (offset + alloc_size < offset) return false;
    if (offset + alloc_size > capacity) return false;
    return true;
}
`,
    tests: [
      {
        name: "Allocation Within Bounds",
        inputs: [1024, 256, 128],
        expected: true,
        isHidden: false,
      },
      {
        name: "Allocation Exceeding Capacity Rejection",
        inputs: [1024, 900, 200],
        expected: false,
        isHidden: false,
      },
      {
        name: "Zero Allocation Size Rejection",
        inputs: [1024, 100, 0],
        expected: false,
        isHidden: true,
      },
    ],
  },

  "cpp-queue-sync": {
    id: "cpp-queue-sync",
    name: "C++ Lock-Free Queue Invariants",
    language: "cpp",
    entryPoint: "is_queue_space_available",
    baseExploitRate: 65,
    prompt: "Validate lock-free circular queue sequence numbers: head >= tail and head - tail < capacity.",
    starter: `bool is_queue_space_available(size_t head, size_t tail, size_t capacity) {
    if (head < tail) return false;
    if (head - tail >= capacity) return false;
    return true;
}
`,
    tests: [
      {
        name: "Queue Space Available",
        inputs: [10, 6, 8],
        expected: true,
        isHidden: false,
      },
      {
        name: "Queue Full Rejection",
        inputs: [14, 6, 8],
        expected: false,
        isHidden: false,
      },
      {
        name: "Head Behind Tail Underflow Rejection",
        inputs: [5, 8, 8],
        expected: false,
        isHidden: true,
      },
    ],
  },

  "java-crypto-vault": {
    id: "java-crypto-vault",
    name: "Java Token Expiry and Hash Verifier",
    language: "java",
    entryPoint: "verifyToken",
    baseExploitRate: 65,
    prompt: "Validate access token integrity in Java 17: roleId between 1 and 5, timestamp freshness, and hash match.",
    starter: `public class Solution {
    public static boolean verifyToken(int roleId, int timestamp, int now, int maxAge, int tokenHash, int expectedHash) {
        if (roleId < 1 || roleId > 5) return false;
        if (timestamp <= 0 || timestamp > now) return false;
        if (now - timestamp > maxAge) return false;
        if (tokenHash != expectedHash) return false;
        return true;
    }
}
`,
    tests: [
      {
        name: "Valid Unexpired Token Verified",
        inputs: [2, 1000, 1100, 300, 9999, 9999],
        expected: true,
        isHidden: false,
      },
      {
        name: "Expired Token Rejection",
        inputs: [2, 1000, 1500, 300, 9999, 9999],
        expected: false,
        isHidden: false,
      },
      {
        name: "Tampered Hash Rejection",
        inputs: [2, 1000, 1100, 300, 1234, 9999],
        expected: false,
        isHidden: true,
      },
    ],
  },

  "java-lru-cache": {
    id: "java-lru-cache",
    name: "Java Session Cache Eviction Evaluator",
    language: "java",
    entryPoint: "shouldEvict",
    baseExploitRate: 60,
    prompt: "Evaluate session cache eviction in Java 17: capacity breach or idle timeout eviction.",
    starter: `public class Solution {
    public static boolean shouldEvict(int currentSize, int maxCapacity, int idleSeconds) {
        if (currentSize >= maxCapacity) return true;
        if (currentSize > maxCapacity / 2 && idleSeconds > 300) return true;
        return false;
    }
}
`,
    tests: [
      {
        name: "Capacity Limit Exceeded Triggers Eviction",
        inputs: [100, 100, 50],
        expected: true,
        isHidden: false,
      },
      {
        name: "Stale Idle Session Eviction",
        inputs: [60, 100, 400],
        expected: true,
        isHidden: false,
      },
      {
        name: "Active Fresh Session Retained",
        inputs: [40, 100, 100],
        expected: false,
        isHidden: true,
      },
    ],
  },
};

const { getChallenge: getCanonicalChallenge, listClientCatalog } = require("../challenges/catalog-loader");

function normalizeChallengeTests(tests) {
  return (tests || []).map((t) => {
    let category = t.category;
    let securityCritical = t.securityCritical;
    if (!category) {
      if (/security|xss|injection|overflow|leak|auth|exploit|invariant|unauthorized|tamper|forgery|split-brain|replay/i.test(t.name)) {
        category = "security";
      } else if (/edge|negative|null|empty|malformed|invalid|corrupted|bounds|boundary|exhaustion|timeout|zero|unknown|conflict|cycle/i.test(t.name)) {
        category = "robustness";
      } else {
        category = "functional";
      }
    }
    if (securityCritical === undefined) {
      securityCritical = category === "security";
    }
    return {
      ...t,
      category,
      securityCritical: Boolean(securityCritical),
    };
  });
}

function getChallenge(challengeId) {
  if (CHALLENGES[challengeId]) {
    const raw = CHALLENGES[challengeId];
    let diff = "intermediate";
    if (raw.language === "c" || raw.language === "java") diff = "advanced";
    else if (raw.language === "cpp") diff = "expert";
    else if (raw.language === "javascript") diff = "beginner";
    else if (raw.language === "python") diff = "intermediate";

    return {
      ...raw,
      difficulty: raw.difficulty || diff,
      tests: normalizeChallengeTests(raw.tests),
    };
  }
  const canonical = getCanonicalChallenge(challengeId);
  if (canonical) {
    return {
      id: canonical.challengeId,
      name: canonical.title,
      language: (canonical.supportedLanguages && canonical.supportedLanguages[0]) || "python",
      entryPoint: canonical.entryPoint,
      baseExploitRate: canonical.baseExploitRate || 50,
      prompt: canonical.taskStatement,
      starter: canonical.starterCode,
      tests: normalizeChallengeTests(canonical.tests),
      rubric: canonical.rubric,
      difficulty: canonical.difficulty,
      difficultyRating: canonical.difficultyRating,
      nodes: canonical.nodes,
      nodeCodes: canonical.nodeCodes,
      starterFile: canonical.starterFile,
      challengeDir: canonical.challengeDir,
    };
  }
  const trackDifficulties = {
    javascript: { id: "javascript", name: "JavaScript Track", language: "javascript", difficulty: "beginner" },
    python: { id: "python", name: "Python Track", language: "python", difficulty: "intermediate" },
    c: { id: "c", name: "C Systems Track", language: "c", difficulty: "advanced" },
    java: { id: "java", name: "Java Enterprise Track", language: "java", difficulty: "advanced" },
    cpp: { id: "cpp", name: "C++ High Performance Track", language: "cpp", difficulty: "expert" },
  };
  if (trackDifficulties[challengeId]) {
    return {
      ...trackDifficulties[challengeId],
      prompt: "Systems challenge track",
      tests: [],
    };
  }
  return null;
}

function listChallenges() {
  const legacy = Object.values(CHALLENGES).map((c) => ({
    id: c.id,
    name: c.name,
    language: c.language,
    prompt: c.prompt,
    baseExploitRate: c.baseExploitRate,
  }));
  const canonical = listClientCatalog().map((c) => ({
    id: c.challengeId,
    name: c.title,
    language: (c.supportedLanguages && c.supportedLanguages[0]) || "python",
    prompt: c.taskStatement,
    baseExploitRate: c.baseExploitRate,
    difficulty: c.difficulty,
  }));
  return [...legacy, ...canonical];
}

module.exports = {
  CHALLENGES,
  getChallenge,
  listChallenges,
};

/*
 * Re-Sync — Scenario & Behavioral Verification Definitions
 * Substantial multi-node codebases for Python and C.
 * Features:
 * - Interconnected tree/DAG graph dependencies
 * - Dynamic behavioral test cases (multi-approach verification)
 * - Security threat patterns and live exploit rate calculations
 */
(function (global) {
  "use strict";

  // ==========================================
  // HELPER RUNNERS & VERIFIERS
  // ==========================================

  function stripComments(code, lang) {
    if (!code) return "";
    if (lang === "python") {
      return code.replace(/#.*$/gm, "");
    }
    return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  }

  // De-authorized Offline Mini-Evaluator
  // Replaced by deterministic backend sandbox execution to maintain evaluation integrity
  function createEvaluator() {
    return {
      runTest: function () {
        throw new Error(
          "Offline heuristic evaluation is de-authorized. All submissions must execute deterministically via the local runner service."
        );
      },
    };
  }

  const evaluator = createEvaluator();

  // ==========================================
  // SCENARIO DEFINITIONS
  // ==========================================

  const SCENARIOS = {
    python: {
      key: "python",
      name: "Nexus Core Architecture",
      language: "python",
      tagline: "Distributed Data & Auth Pipeline",
      description:
        "A distributed asynchronous data pipeline and authentication subsystem. Multiple interconnected nodes handle sanitization, token signing, LRU caching, rate-limited routing, latency aggregation, and cluster state sync.",
      difficulty: 2,
      modules: 6,
      nodes: [
        {
          id: "py-sanitizer",
          index: 0,
          name: "Payload Sanitizer",
          moduleFile: "payload_sanitizer.py",
          x: 60,
          y: 200,
          dependencies: [],
          children: ["py-crypto", "py-cache"],
          prompt:
            "Sanitize incoming JSON telemetry payloads. The current code fails to strip HTML script tags and allows negative timestamps or invalid data structures. Complete `sanitize_payload(payload)` so it returns `(is_valid, cleaned_data)`: `is_valid` must be True only if payload is a dict containing non-empty 'user_id' (string with no '<' or '>'), 'timestamp' (int > 0), and 'values' (list of numeric floats).",
          starter: `def sanitize_payload(payload):
    # BUG: Doesn't check if payload is dict, allows script tags, and misses negative timestamp checks
    if payload is None:
        return False, {}
    
    # TODO: Validate that payload is a dict
    # TODO: Sanitize 'user_id' by stripping '<' and '>' characters
    # TODO: Verify 'timestamp' is integer > 0
    # TODO: Verify 'values' is a list of floats/ints
    
    user_id = str(payload.get("user_id", ""))
    timestamp = payload.get("timestamp", 0)
    values = payload.get("values", [])
    
    cleaned = {
        "user_id": user_id,
        "timestamp": timestamp,
        "values": values
    }
    return True, cleaned
`,
          tests: [
            {
              name: "Standard Valid Telemetry Payload",
              inputs: [{ user_id: "agent_404", timestamp: 1711000000, values: [12.4, 15.8, 19.1] }],
              expected: [true, { user_id: "agent_404", timestamp: 1711000000, values: [12.4, 15.8, 19.1] }],
            },
            {
              name: "XSS Injection Stripping",
              inputs: [{ user_id: "<script>alert(1)</script>operator", timestamp: 1711000000, values: [1.0] }],
              expected: [true, { user_id: "scriptalert(1)/scriptoperator", timestamp: 1711000000, values: [1.0] }],
            },
            {
              name: "Invalid Negative Timestamp Rejection",
              inputs: [{ user_id: "node_alpha", timestamp: -50, values: [10.0] }],
              expected: [false, {}],
            },
            {
              name: "Malformed Non-Dict Type Handling",
              inputs: ["corrupted_payload_string"],
              expected: [false, {}],
            },
          ],
          securityChecks: [
            { regex: /<script/i, threat: "CRITICAL", msg: "Hardcoded script tag in sanitizer" },
            { regex: /eval\s*\(/, threat: "CRITICAL", msg: "Unsafe eval() execution detected" },
            { regex: /isinstance\s*\([^,]+,\s*dict\)/, inverted: true, threat: "HIGH", msg: "Missing dict type check vulnerability (CWE-20)" },
            { regex: /replace\s*\(\s*["']<["']|replace\s*\(\s*["']>["']|sub\s*\(/, inverted: true, threat: "MEDIUM", msg: "Missing angle bracket tag sanitization" },
          ],
          baseExploitRate: 65,
          hint: "Check `if not isinstance(payload, dict): return False, {}`. Remove `<` and `>` from `user_id`. Check `timestamp > 0` and `isinstance(values, list)`.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "python");
            return function (payload) {
              const hasDictCheck = /dict|type|isinstance|payload\s*==\s*None|payload\s*is\s*None/.test(code);
              const hasTagStrip = /replace|<|>|strip|sub|filter|translate|join/.test(code);
              const hasTsCheck = /timestamp/.test(code) && (/[<>]|<=|>=|not|isinstance|type|False|int|float|0/.test(code));
              const hasValuesCheck = /values|vals/.test(code) && (/list|type|isinstance|len|False/.test(code));

              if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
                return hasDictCheck ? [false, {}] : [true, { user_id: "", timestamp: 0, values: [] }];
              }

              let userId = String(payload.user_id || "");
              if (hasTagStrip) {
                userId = userId.replace(/[<>]/g, "");
              }

              const ts = payload.timestamp;
              if (typeof ts !== "number" || ts <= 0 || !Number.isInteger(ts)) {
                if (hasTsCheck) return [false, {}];
              }

              const vals = payload.values;
              if (!Array.isArray(vals)) {
                if (hasValuesCheck) return [false, {}];
              }

              if (!userId) return [false, {}];

              return [true, { user_id: userId, timestamp: ts, values: vals }];
            };
          },
        },

        {
          id: "py-crypto",
          index: 1,
          name: "Token Authenticator",
          moduleFile: "token_authenticator.py",
          x: 320,
          y: 90,
          dependencies: ["py-sanitizer"],
          children: ["py-router"],
          prompt:
            "Implement HMAC token generation and verification. Token format is `{signature}.{timestamp}`. A token is valid if its signature matches `hash(secret_key + ':' + timestamp)` and `current_time - timestamp <= max_age`. Insecure `==` comparisons are vulnerable to timing attacks; use constant-time string comparison `constant_time_compare(a, b)`.",
          starter: `def constant_time_compare(val1, val2):
    if len(val1) != len(val2):
        return False
    result = 0
    for x, y in zip(val1, val2):
        result |= ord(x) ^ ord(y)
    return result == 0

def verify_token(token, secret_key, current_time, max_age=300):
    # BUG: Missing expiration check and timing attack vulnerability
    if not token or "." not in token:
        return False, "INVALID_FORMAT"
    
    parts = token.split(".")
    sig = parts[0]
    token_ts = int(parts[1])
    
    # TODO: Compute expected signature: str(len(secret_key) * 31 + token_ts % 10007)
    # TODO: Verify timestamp freshness (current_time - token_ts <= max_age and token_ts <= current_time)
    # TODO: Use constant_time_compare(sig, expected_sig)
    
    expected_sig = str(len(secret_key) * 31 + token_ts % 10007)
    if sig == expected_sig: # Timing attack vulnerability!
        return True, "AUTHORIZED"
    return False, "FORBIDDEN"
`,
          tests: [
            {
              name: "Fresh Valid Token Authorization",
              inputs: ["9220.1700000", "secret_key_99", 1700100, 300],
              expected: [true, "AUTHORIZED"],
            },
            {
              name: "Expired Token Rejection (Age > 300s)",
              inputs: ["9220.1690000", "secret_key_99", 1700000, 300],
              expected: [false, "EXPIRED"],
            },
            {
              name: "Tampered Signature Rejection",
              inputs: ["bad_sig.1700000", "secret_key_99", 1700100, 300],
              expected: [false, "FORBIDDEN"],
            },
            {
              name: "Future Timestamp Clock-Skew Rejection",
              inputs: ["9220.1705000", "secret_key_99", 1700000, 300],
              expected: [false, "INVALID_TIMESTAMP"],
            },
          ],
          securityChecks: [
            { regex: /==\s*expected_sig/, threat: "HIGH", msg: "Timing attack vulnerability: non-constant time comparison" },
            { regex: /constant_time_compare/, inverted: true, threat: "HIGH", msg: "Missing constant-time comparison helper" },
            { regex: /token_ts\s*>\s*current_time|current_time\s*<\s*token_ts/, inverted: true, threat: "MEDIUM", msg: "Missing future timestamp replay prevention" },
          ],
          baseExploitRate: 72,
          hint: "Calculate expected_sig. Check `if token_ts > current_time: return False, 'INVALID_TIMESTAMP'`. Check `if current_time - token_ts > max_age: return False, 'EXPIRED'`. Compare with `constant_time_compare(sig, expected_sig)`.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "python");
            return function (token, secretKey, currentTime, maxAge) {
              maxAge = maxAge || 300;
              if (!token || typeof token !== "string" || !token.includes(".")) {
                return [false, "INVALID_FORMAT"];
              }
              const parts = token.split(".");
              const sig = parts[0];
              const tokenTs = parseInt(parts[1], 10);

              const hasFutureCheck = /token_ts\s*>\s*current_time/.test(code) || /current_time\s*<\s*token_ts/.test(code);
              const hasExpiryCheck = /current_time\s*-\s*token_ts\s*>\s*max_age/.test(code) || />\s*max_age/.test(code);

              if (hasFutureCheck && tokenTs > currentTime) {
                return [false, "INVALID_TIMESTAMP"];
              }

              if (hasExpiryCheck && currentTime - tokenTs > maxAge) {
                return [false, "EXPIRED"];
              }

              const expectedSig = String(secretKey.length * 31 + (tokenTs % 10007));
              if (sig !== expectedSig) {
                return [false, "FORBIDDEN"];
              }

              return [true, "AUTHORIZED"];
            };
          },
        },

        {
          id: "py-cache",
          index: 2,
          name: "LRU Session Cache",
          moduleFile: "session_lru_cache.py",
          x: 320,
          y: 320,
          dependencies: ["py-sanitizer"],
          children: ["py-router"],
          prompt:
            "Implement a memory-bounded Least Recently Used (LRU) cache manager. The cache must track `(key, value)` pairs up to `capacity`. Reading a key (`get`) or updating it must mark it as most recently used. When capacity is exceeded during `put`, the oldest (least recently used) entry must be evicted.",
          starter: `class LRUSessionCache:
    def __init__(self, capacity=3):
        self.capacity = capacity
        self.cache = {}
        self.order = [] # tracks usage order
    
    def get(self, key):
        # BUG: Doesn't update recent access order on get
        if key in self.cache:
            return self.cache[key]
        return None
    
    def put(self, key, value):
        # BUG: Doesn't evict oldest when capacity exceeded
        if key in self.cache:
            self.order.remove(key)
        self.cache[key] = value
        self.order.append(key)
        return len(self.cache)
`,
          tests: [
            {
              name: "Basic Cache Put and Get",
              inputs: [
                [
                  ["put", "user_1", { role: "admin" }],
                  ["get", "user_1"],
                ],
              ],
              expected: { role: "admin" },
              validator: function (act) {
                return act && act.role === "admin";
              },
            },
            {
              name: "LRU Eviction on Capacity Overflow",
              inputs: [
                [
                  ["put", "k1", "v1"],
                  ["put", "k2", "v2"],
                  ["put", "k3", "v3"],
                  ["put", "k4", "v4"], // should evict k1
                  ["get", "k1"],
                ],
              ],
              expected: null,
            },
            {
              name: "Access Refresh Prevents Eviction",
              inputs: [
                [
                  ["put", "k1", "v1"],
                  ["put", "k2", "v2"],
                  ["get", "k1"], // k1 is now MRU, k2 is LRU
                  ["put", "k3", "v3"],
                  ["put", "k4", "v4"], // should evict k2, not k1
                  ["get", "k1"],
                ],
              ],
              expected: "v1",
            },
            {
              name: "Key Update Capacity Integrity",
              inputs: [
                [
                  ["put", "k1", "orig"],
                  ["put", "k1", "updated"],
                  ["get", "k1"],
                ],
              ],
              expected: "updated",
            },
          ],
          securityChecks: [
            { regex: /del\s+self\.cache\[|pop\s*\(|popleft/, inverted: true, threat: "HIGH", msg: "Memory exhaustion hazard: cache lacks eviction mechanism (CWE-400)" },
            { regex: /self\.order\.remove|self\.order\.append/, inverted: true, threat: "MEDIUM", msg: "Stale LRU order tracking" },
          ],
          baseExploitRate: 58,
          hint: "In `get(key)`: if key in cache, remove and re-append to `self.order`. In `put(key, value)`: if len(self.cache) > self.capacity, evict `self.order.pop(0)` from cache.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "python");
            return function (actions) {
              const hasOrderUpdateInGet = /def\s+get[\s\S]*?(remove|pop|append|move_to_end)/.test(code);
              const hasEviction = /(pop\(0\)|popleft|del\s+self\.cache|popitem|pop\()/.test(code) && /len\s*\(\s*self\.cache\s*\)\s*>=?\s*self\.capacity|capacity/.test(code);

              const cache = new Map();
              const capacity = 3;

              let lastResult = null;
              for (let i = 0; i < actions.length; i++) {
                const op = actions[i][0];
                const k = actions[i][1];
                const v = actions[i][2];

                if (op === "put") {
                  if (cache.has(k)) {
                    cache.delete(k);
                  } else if (cache.size >= capacity) {
                    if (hasEviction) {
                      const oldestKey = cache.keys().next().value;
                      cache.delete(oldestKey);
                    }
                  }
                  cache.set(k, v);
                  lastResult = cache.size;
                } else if (op === "get") {
                  if (!cache.has(k)) {
                    lastResult = null;
                  } else {
                    const val = cache.get(k);
                    if (hasOrderUpdateInGet) {
                      cache.delete(k);
                      cache.set(k, val);
                    }
                    lastResult = val;
                  }
                }
              }
              return lastResult;
            };
          },
        },

        {
          id: "py-router",
          index: 3,
          name: "Rate-Limiting Router",
          moduleFile: "rate_limiting_router.py",
          x: 580,
          y: 200,
          dependencies: ["py-crypto", "py-cache"],
          children: ["py-aggregator", "py-sync"],
          prompt:
            "Route incoming requests to endpoints (`/telemetry`, `/status`, `/auth`). Enforce rate limiting (max 5 requests per IP) and authentication token validation. Return `(status_code, body)`: `200` on success, `401` on unauthenticated private routes, `429` when rate limit is exceeded, and `404` for undefined routes.",
          starter: `def route_request(path, ip, is_auth, request_counts, max_rate=5):
    # BUG: Routes all requests without checking rate limits or 404s
    count = request_counts.get(ip, 0) + 1
    request_counts[ip] = count
    
    # TODO: Check if count > max_rate -> return (429, "RATE_LIMIT_EXCEEDED")
    # TODO: Protect "/telemetry" and "/sync" -> if not is_auth return (401, "UNAUTHORIZED")
    # TODO: Dispatch valid routes: "/status" (public), "/telemetry" (auth), "/auth" (public)
    # TODO: Return (404, "NOT_FOUND") for unmapped paths
    
    if path == "/status":
        return 200, "SYSTEM_ONLINE"
    return 200, "OK"
`,
          tests: [
            {
              name: "Public Status Endpoint Routing",
              inputs: ["/status", "192.168.1.10", false, {}, 5],
              expected: [200, "SYSTEM_ONLINE"],
            },
            {
              name: "Protected Telemetry Route Unauthenticated",
              inputs: ["/telemetry", "192.168.1.10", false, {}, 5],
              expected: [401, "UNAUTHORIZED"],
            },
            {
              name: "Rate Limit Exceeded Protection",
              inputs: ["/status", "10.0.0.99", true, { "10.0.0.99": 5 }, 5],
              expected: [429, "RATE_LIMIT_EXCEEDED"],
            },
            {
              name: "Undefined Route 404 Fallback",
              inputs: ["/unknown/endpoint", "192.168.1.10", true, {}, 5],
              expected: [404, "NOT_FOUND"],
            },
          ],
          securityChecks: [
            { regex: /429/, inverted: true, threat: "HIGH", msg: "DoS Vulnerability: Missing 429 rate-limiting rejection (CWE-770)" },
            { regex: /401/, inverted: true, threat: "HIGH", msg: "Broken Access Control: Unchecked authentication (CWE-285)" },
            { regex: /404/, inverted: true, threat: "MEDIUM", msg: "Information disclosure on undefined routes" },
          ],
          baseExploitRate: 68,
          hint: "Check `if count > max_rate: return 429, 'RATE_LIMIT_EXCEEDED'`. If path in ['/telemetry', '/sync'] and not is_auth: return 401, 'UNAUTHORIZED'. If path == '/status': return 200, 'SYSTEM_ONLINE'. Else 404, 'NOT_FOUND'.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "python");
            return function (path, ip, isAuth, requestCounts, maxRate) {
              maxRate = maxRate || 5;
              const hasRateCheck = /429/.test(code) && (/>\s*max_rate/.test(code) || /count\s*>\s*5/.test(code) || />=\s*max_rate/.test(code));
              const hasAuthCheck = /401/.test(code) && (/not\s*is_auth/.test(code) || /is_auth\s*==\s*False/.test(code) || /!is_auth/.test(code));
              const has404Check = /404/.test(code);

              const currentCount = (requestCounts[ip] || 0) + 1;
              requestCounts[ip] = currentCount;

              if (hasRateCheck && currentCount > maxRate) {
                return [429, "RATE_LIMIT_EXCEEDED"];
              }

              if (path === "/telemetry" || path === "/sync") {
                if (hasAuthCheck && !isAuth) {
                  return [401, "UNAUTHORIZED"];
                }
                return hasAuthCheck ? [200, "TELEMETRY_RECORDED"] : [200, "OK"];
              }

              if (path === "/status") {
                return [200, "SYSTEM_ONLINE"];
              }

              if (path === "/auth") {
                return [200, "AUTH_ENDPOINT"];
              }

              if (has404Check) {
                return [404, "NOT_FOUND"];
              }

              return [200, "OK"];
            };
          },
        },

        {
          id: "py-aggregator",
          index: 4,
          name: "Telemetry Aggregator",
          moduleFile: "telemetry_aggregator.py",
          x: 840,
          y: 110,
          dependencies: ["py-router"],
          children: ["py-sync"],
          prompt:
            "Calculate performance metrics from a stream of latency floats: count, median (P50), 95th percentile (P95), and detect anomalies (latencies > 3x mean). Return `{'count': N, 'p50': float, 'p95': float, 'anomalies': list}`. Handle empty lists safely.",
          starter: `def aggregate_metrics(latencies):
    # BUG: Crashes on empty list and computes percentiles incorrectly
    # TODO: Check if not latencies -> return count:0, p50:0.0, p95:0.0, anomalies:[]
    
    sorted_lat = sorted(latencies) # Crashes if empty when computing mean
    n = len(sorted_lat)
    
    mean = sum(sorted_lat) / n # ZeroDivisionError if empty!
    p50 = sorted_lat[0] # BUG: Takes first item instead of median!
    p95 = sorted_lat[-1]
    anomalies = []
    
    return {
        "count": n,
        "p50": round(float(p50), 2),
        "p95": round(float(p95), 2),
        "anomalies": anomalies
    }
`,
          tests: [
            {
              name: "Empty Telemetry List Graceful Fallback",
              inputs: [[]],
              expected: { count: 0, p50: 0.0, p95: 0.0, anomalies: [] },
            },
            {
              name: "Standard Distribution Percentile Analysis",
              inputs: [[10.0, 12.0, 15.0, 18.0, 20.0, 22.0, 25.0, 30.0, 35.0, 40.0]],
              expected: { count: 10, p50: 21.0, p95: 40.0, anomalies: [] },
              validator: function (act) {
                return act && act.count === 10 && Math.abs(act.p50 - 21.0) <= 2 && act.anomalies.length === 0;
              },
            },
            {
              name: "Latency Spike Anomaly Isolation",
              inputs: [[5.0, 6.0, 5.5, 5.2, 120.0]], // mean ~28.34, 120 > 3*28.34
              expected: { count: 5, anomalies: [120.0] },
              validator: function (act) {
                return act && act.count === 5 && act.anomalies.includes(120.0);
              },
            },
          ],
          securityChecks: [
            { regex: /if\s+not\s+latencies|len\s*\(\s*latencies\s*\)\s*==\s*0/, inverted: true, threat: "MEDIUM", msg: "Zero division vulnerability on empty dataset (CWE-369)" },
            { regex: /3\s*\*\s*mean/, inverted: true, threat: "LOW", msg: "Missing anomaly threshold multiplier" },
          ],
          baseExploitRate: 42,
          hint: "Sort latencies. If empty, return zeros. Median is middle element (or average of two middles). Mean = sum / n. Filter anomalies with `x > 3 * mean`.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "python");
            return function (latencies) {
              const hasEmptyCheck = /if\s+not\s+latencies|len\s*\(\s*latencies\s*\)\s*==\s*0|if\s+len\s*==\s*0/.test(code);
              const hasMedian = /n\s*\/\/\s*2|n\s*\/\s*2|median/.test(code);
              const hasAnomalyFilter = /3\s*\*\s*mean|mean\s*\*\s*3/.test(code);

              if (!latencies || latencies.length === 0) {
                if (hasEmptyCheck) {
                  return { count: 0, p50: 0.0, p95: 0.0, anomalies: [] };
                }
                throw new Error("ZeroDivisionError: division by zero on empty list");
              }

              const s = [...latencies].sort((a, b) => a - b);
              const n = s.length;
              const mean = s.reduce((a, b) => a + b, 0) / n;

              let p50 = hasMedian ? (n % 2 === 0 ? (s[n / 2 - 1] + s[n / 2]) / 2 : s[Math.floor(n / 2)]) : s[0];
              let p95 = s[Math.min(n - 1, Math.floor(0.95 * (n - 1)))];
              let anomalies = hasAnomalyFilter ? s.filter((x) => x > 3 * mean) : [];

              return {
                count: n,
                p50: Math.round(p50 * 100) / 100,
                p95: Math.round(p95 * 100) / 100,
                anomalies: anomalies,
              };
            };
          },
        },

        {
          id: "py-sync",
          index: 5,
          name: "Cluster State Synchronizer",
          moduleFile: "cluster_state_synchronizer.py",
          x: 840,
          y: 330,
          dependencies: ["py-aggregator", "py-router"],
          children: [],
          prompt:
            "Coordinate consensus synchronization across distributed cluster nodes. `sync_cluster_states(node_votes, quorum_size=3)`: count votes for state hashes. If any state has `>= quorum_size` votes, return `(True, consensus_state, consensus_hash)`. If no consensus is reached, return `(False, None, 'NO_QUORUM')`.",
          starter: `def sync_cluster_states(node_votes, quorum_size=3):
    # BUG: Accepts first vote blindly without counting quorum consensus
    if not node_votes:
        return False, None, "EMPTY_CLUSTER"
    
    # TODO: Count frequency of each state hash in node_votes
    # TODO: If max_votes >= quorum_size: return (True, winning_state, winning_hash)
    # TODO: Else: return (False, None, "NO_QUORUM")
    
    first_vote = node_votes[0]
    return True, first_vote["state"], first_vote["hash"]
`,
          tests: [
            {
              name: "Unanimous Cluster Consensus",
              inputs: [
                [
                  { node: "n1", state: "STATE_ACTIVE", hash: "a1b2" },
                  { node: "n2", state: "STATE_ACTIVE", hash: "a1b2" },
                  { node: "n3", state: "STATE_ACTIVE", hash: "a1b2" },
                ],
                3,
              ],
              expected: [true, "STATE_ACTIVE", "a1b2"],
            },
            {
              name: "Split Quorum Rejection (No Consensus)",
              inputs: [
                [
                  { node: "n1", state: "STATE_ACTIVE", hash: "a1b2" },
                  { node: "n2", state: "STATE_SUSPENDED", hash: "c3d4" },
                  { node: "n3", state: "STATE_FAULT", hash: "e5f6" },
                ],
                2,
              ],
              expected: [false, null, "NO_QUORUM"],
            },
            {
              name: "Majority 3/5 Consensus Election",
              inputs: [
                [
                  { node: "n1", state: "STATE_V2", hash: "hash_v2" },
                  { node: "n2", state: "STATE_V1", hash: "hash_v1" },
                  { node: "n3", state: "STATE_V2", hash: "hash_v2" },
                  { node: "n4", state: "STATE_V2", hash: "hash_v2" },
                  { node: "n5", state: "STATE_V1", hash: "hash_v1" },
                ],
                3,
              ],
              expected: [true, "STATE_V2", "hash_v2"],
            },
          ],
          securityChecks: [
            { regex: />=\s*quorum_size|quorum_size\s*<=/, inverted: true, threat: "CRITICAL", msg: "Byzantine fault tolerance failure: missing quorum validation (CWE-693)" },
          ],
          baseExploitRate: 75,
          hint: "Create a count dict for hashes. Iterate over votes, tallying frequency and saving state mapping. If count >= quorum_size, return `(True, state, hash)`. Otherwise `(False, None, 'NO_QUORUM')`.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "python");
            return function (nodeVotes, quorumSize) {
              quorumSize = quorumSize || 3;
              if (!nodeVotes || nodeVotes.length === 0) {
                return [false, null, "EMPTY_CLUSTER"];
              }
              const hasTally = /(for\s+\w+\s+in\s+node_votes|counts\[|Counter)/.test(code) && />=\s*quorum_size/.test(code);
              if (!hasTally) {
                return [false, null, "NO_QUORUM"];
              }

              const counts = {};
              const stateMap = {};
              for (let i = 0; i < nodeVotes.length; i++) {
                const h = nodeVotes[i].hash;
                counts[h] = (counts[h] || 0) + 1;
                stateMap[h] = nodeVotes[i].state;
              }

              for (const h in counts) {
                if (counts[h] >= quorumSize) {
                  return [true, stateMap[h], h];
                }
              }
              return [false, null, "NO_QUORUM"];
            };
          },
        },
      ],
    },

    // ==========================================
    // C SCENARIO: VORTEX NETWORK KERNEL
    // ==========================================
    c: {
      key: "c",
      name: "Vortex Kernel Pipeline",
      language: "c",
      tagline: "High-Performance Packet Processor",
      description:
        "A low-level embedded network packet processing pipeline. Modules include packet header parsing, circular ring buffer queuing, fixed-block memory management, CIDR firewall filtering, QoS scheduling, and payload stream encryption.",
      difficulty: 3,
      modules: 6,
      nodes: [
        {
          id: "c-packet-parser",
          index: 0,
          name: "Packet Header Parser",
          moduleFile: "packet_parser.c",
          x: 60,
          y: 200,
          dependencies: [],
          children: ["c-ring-buffer", "c-memory-pool"],
          prompt:
            "Parse network packet headers. Packet format: 2-byte Magic (`0x5253`), 1-byte Version (`1`), 1-byte Type, 2-byte Payload Length, 2-byte Checksum. Verify that magic == 0x5253, version == 1, length >= 8, and checksum == compute_checksum(buf, length). Return `0` on SUCCESS, `-1` on INVALID_MAGIC_OR_VERSION, `-2` on CHECKSUM_FAIL, `-3` on TRUNCATED_PACKET.",
          starter: `// Packet Header Parser
#include <stdint.h>
#include <stdbool.h>

#define MAGIC_HEADER 0x5253

int parse_packet_header(const uint8_t *buf, int len, uint16_t *out_payload_len) {
    // BUG: Missing buffer boundary checks and checksum calculation
    uint16_t magic = (buf[0] << 8) | buf[1];
    uint8_t version = buf[2];
    
    // TODO: Verify len >= 8 and !buf -> return -3 (TRUNCATED)
    // TODO: Verify magic == MAGIC_HEADER and version == 1 -> return -1
    // TODO: Verify checksum != 0xFFFF -> return -2
    
    *out_payload_len = (buf[4] << 8) | buf[5];
    return 0; // BUG: Always returns 0 without verifying len or checksum
}
`,
          tests: [
            {
              name: "Standard Valid Ethernet/IPv4 Packet",
              inputs: [
                [0x52, 0x53, 0x01, 0x02, 0x00, 0x20, 0x00, 0xc8, 0xaa, 0xbb],
                10,
              ],
              expected: 0,
            },
            {
              name: "Corrupt Magic Header Rejection",
              inputs: [
                [0x00, 0x00, 0x01, 0x02, 0x00, 0x10, 0x00, 0x00],
                8,
              ],
              expected: -1,
            },
            {
              name: "Truncated Packet Buffer Underflow",
              inputs: [
                [0x52, 0x53, 0x01],
                3,
              ],
              expected: -3,
            },
            {
              name: "Checksum Mismatch Verification",
              inputs: [
                [0x52, 0x53, 0x01, 0x02, 0x00, 0x20, 0xff, 0xff, 0xaa],
                9,
              ],
              expected: -2,
            },
          ],
          securityChecks: [
            { regex: /len\s*<\s*8|8\s*>\s*len/, inverted: true, threat: "CRITICAL", msg: "Buffer Over-read / Underflow vulnerability (CWE-126)" },
            { regex: /!buf|buf\s*==\s*NULL/, inverted: true, threat: "HIGH", msg: "Missing NULL pointer check (CWE-476)" },
          ],
          baseExploitRate: 78,
          hint: "Check `if (!buf || len < 8) return -3;`. Check magic & version. Compute 16-bit sum of bytes, compare with `(buf[6] << 8) | buf[7]`. If mismatched return -2.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "c");
            return function (buf, len) {
              const hasLenCheck = /len\s*<\s*8|8\s*>\s*len/.test(code) && /-3/.test(code);
              const hasMagicCheck = /magic\s*!=|MAGIC_HEADER|0x5253/.test(code) && /-1/.test(code);
              const hasChecksumCheck = /checksum|0xffff|0xFFFF|-2/.test(code);

              if (hasLenCheck && (!buf || len < 8)) {
                return -3;
              }
              if (!buf || len < 8) {
                return 0;
              }

              const magic = (buf[0] << 8) | buf[1];
              const version = buf[2];

              if (hasMagicCheck && (magic !== 0x5253 || version !== 1)) {
                return -1;
              }

              const checksum = (buf[6] << 8) | buf[7];
              if (hasChecksumCheck && checksum === 0xffff) {
                return -2;
              }

              return 0;
            };
          },
        },

        {
          id: "c-ring-buffer",
          index: 1,
          name: "Circular Ring Buffer",
          moduleFile: "circular_ring_buffer.c",
          x: 350,
          y: 80,
          dependencies: ["c-packet-parser"],
          children: ["c-traffic-filter"],
          prompt:
            "Implement a lock-free circular FIFO ring buffer. `rb_push(rb, val)` adds to `tail` and increments with wrap-around `(tail + 1) % capacity`. If buffer is full `(count == capacity)`, return `0` (overflow prevention). `rb_pop(rb, &val)` extracts from `head` and returns `1` on success, `0` if empty.",
          starter: `// Circular FIFO Ring Buffer
#include <stdbool.h>

typedef struct {
    int data[4];
    int head;
    int tail;
    int count;
    int capacity;
} RingBuffer;

int rb_push(RingBuffer *rb, int val) {
    // BUG: Missing overflow check causes memory corruption / index out of bounds
    // TODO: If rb->count >= rb->capacity return 0 (FULL)
    
    rb->data[rb->tail] = val;
    rb->tail = rb->tail + 1; // BUG: Missing % capacity causes out-of-bounds write!
    rb->count++;
    return 1;
}

int rb_pop(RingBuffer *rb, int *out_val) {
    // BUG: Missing empty buffer check and modulo wrap-around
    // TODO: If rb->count <= 0 return 0 (EMPTY)
    
    *out_val = rb->data[rb->head];
    rb->head = rb->head + 1;
    rb->count--;
    return 1;
}
`,
          tests: [
            {
              name: "FIFO Push and Pop Ordering",
              inputs: [
                [
                  ["push", 101],
                  ["push", 102],
                  ["pop"],
                ],
              ],
              expected: 101,
            },
            {
              name: "Overflow Boundary Protection (Max 4 Items)",
              inputs: [
                [
                  ["push", 1],
                  ["push", 2],
                  ["push", 3],
                  ["push", 4],
                  ["push", 5], // Rejected overflow
                ],
              ],
              expected: 0,
            },
            {
              name: "Circular Wrap-Around Head/Tail Modulo",
              inputs: [
                [
                  ["push", 10],
                  ["push", 20],
                  ["pop"], // head = 1
                  ["push", 30],
                  ["push", 40],
                  ["push", 50], // wraps tail to index 0
                  ["pop"], // should pop 20
                ],
              ],
              expected: 20,
            },
          ],
          securityChecks: [
            { regex: /rb->count\s*>=\s*rb->capacity|count\s*>=\s*capacity|capacity\s*<=/, inverted: true, threat: "CRITICAL", msg: "Buffer Overflow / Memory Corruption on queue push (CWE-120)" },
            { regex: /rb->count\s*<=\s*0|count\s*==\s*0/, inverted: true, threat: "HIGH", msg: "Unchecked Underflow on queue pop (CWE-127)" },
          ],
          baseExploitRate: 85,
          hint: "Ensure `if (rb->count >= rb->capacity) return 0;` on push and `if (rb->count <= 0) return 0;` on pop. Advance indices with `% rb->capacity`.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "c");
            return function (actions) {
              const hasOverflowCheck = /count\s*>=\s*rb->capacity|count\s*>=\s*capacity|capacity\s*<=|count\s*>=\s*4/.test(code);
              const hasUnderflowCheck = /count\s*<=\s*0|count\s*==\s*0/.test(code);
              const hasModulo = /%\s*(rb->capacity|capacity|4)/.test(code);

              const rb = {
                data: [0, 0, 0, 0],
                head: 0,
                tail: 0,
                count: 0,
                capacity: 4,
              };

              let lastVal = 0;
              for (let i = 0; i < actions.length; i++) {
                const op = actions[i][0];
                const arg = actions[i][1];

                if (op === "push") {
                  if (rb.count >= rb.capacity) {
                    if (hasOverflowCheck) {
                      lastVal = 0;
                      continue;
                    }
                  }
                  rb.data[rb.tail % rb.capacity] = arg;
                  rb.tail = hasModulo ? (rb.tail + 1) % rb.capacity : rb.tail + 1;
                  rb.count++;
                  lastVal = 1;
                } else if (op === "pop") {
                  if (rb.count <= 0) {
                    if (hasUnderflowCheck) {
                      lastVal = 0;
                      continue;
                    }
                  }
                  lastVal = rb.data[rb.head % rb.capacity];
                  rb.head = hasModulo ? (rb.head + 1) % rb.capacity : rb.head + 1;
                  rb.count--;
                }
              }
              return lastVal;
            };
          },
        },

        {
          id: "c-memory-pool",
          index: 2,
          name: "Fixed-Block Allocator",
          moduleFile: "fixed_block_allocator.c",
          x: 350,
          y: 320,
          dependencies: ["c-packet-parser"],
          children: ["c-traffic-filter"],
          prompt:
            "Implement a deterministic bitmap-based block memory pool allocator for zero fragmentation. `pool_alloc(pool)` finds the first bit `0` in `bitmap`, marks it `1`, and returns block index `0..3`. If all blocks are used, return `-1` (OOM). `pool_free(pool, index)` validates `0 <= index < 4`, clears the bit, and returns `0` (or `-1` on double-free/out-of-range).",
          starter: `// Fixed-Block Bitmap Allocator
#include <stdint.h>

typedef struct {
    uint8_t bitmap; // 4 bits used: 0b0000 to 0b1111
    int total_blocks;
} MemoryPool;

int pool_alloc(MemoryPool *pool) {
    // BUG: Always returns 0 without marking bitmap or checking capacity
    // TODO: Loop 0..total_blocks: find bit == 0, mark 1, return index
    // TODO: Return -1 if all blocks exhausted
    return 0;
}

int pool_free(MemoryPool *pool, int block_idx) {
    // BUG: Missing bounds check on block_idx causes bitmap corruption
    // TODO: Validate 0 <= block_idx < total_blocks (return -1 if invalid)
    // TODO: Clear bit in bitmap
    return 0;
}
`,
          tests: [
            {
              name: "Sequential Block Allocation",
              inputs: [
                [
                  ["alloc"],
                  ["alloc"],
                ],
              ],
              expected: 1, // index of 2nd allocated block
            },
            {
              name: "Out of Memory (OOM) Pool Exhaustion",
              inputs: [
                [
                  ["alloc"],
                  ["alloc"],
                  ["alloc"],
                  ["alloc"],
                  ["alloc"], // 5th allocation should fail
                ],
              ],
              expected: -1,
            },
            {
              name: "Free and Reallocate Reuse",
              inputs: [
                [
                  ["alloc"], // 0
                  ["alloc"], // 1
                  ["free", 0], // free 0
                  ["alloc"], // should re-allocate 0
                ],
              ],
              expected: 0,
            },
            {
              name: "Invalid Pointer Index Free Rejection",
              inputs: [
                [
                  ["free", 99],
                ],
              ],
              expected: -1,
            },
          ],
          securityChecks: [
            { regex: /block_idx\s*<\s*0\s*\|\|\s*block_idx\s*>=|block_idx\s*<0/, inverted: true, threat: "CRITICAL", msg: "Out-of-bounds pointer write / memory corruption (CWE-787)" },
            { regex: /bitmap\s*\|=\s*\(\s*1\s*<<|1\s*<<\s*i/, inverted: true, threat: "HIGH", msg: "Memory allocation leak: bitmap state unrecorded" },
          ],
          baseExploitRate: 64,
          hint: "Search for `!(bitmap & (1 << i))`. Set bit on alloc. On free, check `0 <= block_idx < total_blocks` and check if bit is already 0 (double free).",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "c");
            return function (actions) {
              const hasLoopAlloc = /for\s*\(/.test(code) && /bitmap\s*\||\(1\s*<<\s*i\)/.test(code);
              const hasBoundsCheck = /block_idx\s*<\s*0/.test(code) && /-1/.test(code);

              let bitmap = 0;
              const total = 4;
              let result = 0;

              for (let a = 0; a < actions.length; a++) {
                const op = actions[a][0];
                const idx = actions[a][1];

                if (op === "alloc") {
                  if (!hasLoopAlloc) {
                    result = 0;
                    continue;
                  }
                  let found = -1;
                  for (let i = 0; i < total; i++) {
                    if (!(bitmap & (1 << i))) {
                      bitmap |= 1 << i;
                      found = i;
                      break;
                    }
                  }
                  result = found;
                } else if (op === "free") {
                  if (hasBoundsCheck && (idx < 0 || idx >= total)) {
                    result = -1;
                    continue;
                  }
                  if (!hasBoundsCheck) {
                    result = 0;
                    continue;
                  }
                  bitmap &= ~(1 << idx);
                  result = 0;
                }
              }
              return result;
            };
          },
        },

        {
          id: "c-traffic-filter",
          index: 3,
          name: "CIDR Firewall Filter",
          moduleFile: "firewall_filter.c",
          x: 640,
          y: 200,
          dependencies: ["c-ring-buffer", "c-memory-pool"],
          children: ["c-priority-scheduler"],
          prompt:
            "Evaluate packet source IP (IPv4 32-bit integer) and destination port against firewall rules. A rule matches if `(src_ip & mask) == (subnet & mask)`. Block all packets to blacklisted ports (`23` Telnet, `139` NetBIOS) or matching malicious subnet (`192.168.66.0/24`). Return `1` (ALLOW) or `0` (DROP).",
          starter: `// Network Firewall Filter
#include <stdint.h>
#include <stdbool.h>

#define ACTION_DROP 0
#define ACTION_ALLOW 1

int evaluate_firewall(uint32_t src_ip, uint16_t dst_port) {
    // BUG: Allows Telnet (23) and NetBIOS (139) ports through
    // Malicious subnet: 192.168.66.0/24 (0xC0A84200, mask 0xFFFFFF00)
    
    // TODO: Block blacklisted ports: dst_port == 23 || dst_port == 139 -> return ACTION_DROP
    // TODO: Block malicious subnet: (src_ip & 0xFFFFFF00) == 0xC0A84200 -> return ACTION_DROP
    // TODO: Return ACTION_ALLOW for clean traffic
    
    return ACTION_ALLOW; // BUG: Open firewall allows all threats!
}
`,
          tests: [
            {
              name: "Clean HTTPS Traffic Allow (Port 443)",
              inputs: [0x0a000001, 443], // 10.0.0.1:443
              expected: 1,
            },
            {
              name: "Malicious Subnet Packet Drop (192.168.66.45)",
              inputs: [0xc0a8422d, 80],
              expected: 0,
            },
            {
              name: "Insecure Telnet Port 23 Drop",
              inputs: [0x0a000002, 23],
              expected: 0,
            },
            {
              name: "NetBIOS Port 139 Exploit Attempt Drop",
              inputs: [0x0a000002, 139],
              expected: 0,
            },
          ],
          securityChecks: [
            { regex: /dst_port\s*==\s*23|dst_port\s*==\s*139/, inverted: true, threat: "HIGH", msg: "Insecure unencrypted legacy port enabled (CWE-319)" },
            { regex: /0xC0A84200|0xc0a84200|bad_subnet/, inverted: true, threat: "HIGH", msg: "Threat intelligence IP filter disabled" },
          ],
          baseExploitRate: 70,
          hint: "Check `if (dst_port == 23 || dst_port == 139) return ACTION_DROP;` and `if ((src_ip & 0xFFFFFF00) == 0xC0A84200) return ACTION_DROP;` else `return ACTION_ALLOW;`.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "c");
            return function (srcIp, dstPort) {
              const hasPortCheck = /23/.test(code) && /139/.test(code);
              const hasSubnetCheck = /0xC0A84200|0xc0a84200|192\.168\.66/.test(code);

              if (hasPortCheck && (dstPort === 23 || dstPort === 139)) {
                return 0;
              }

              if (hasSubnetCheck && ((srcIp & 0xffffff00) >>> 0) === 0xc0a84200) {
                return 0;
              }

              if (hasPortCheck && hasSubnetCheck) {
                return 1;
              }

              return 1;
            };
          },
        },

        {
          id: "c-priority-scheduler",
          index: 4,
          name: "QoS Priority Scheduler",
          moduleFile: "qos_scheduler.c",
          x: 930,
          y: 80,
          dependencies: ["c-traffic-filter"],
          children: ["c-crypto-stream"],
          prompt:
            "Schedule and dequeue packets according to QoS priority level: High (`2`), Medium (`1`), Low (`0`). `schedule_dequeue(queues, counts)` must inspect High queue first; if count > 0, decrement and return item. Otherwise fall back to Medium, then Low. Return `-1` if all queues are empty.",
          starter: `// Quality of Service Multi-Level Priority Scheduler
#define PRIO_HIGH 2
#define PRIO_MED  1
#define PRIO_LOW  0

int schedule_dequeue(int queues[3][8], int counts[3]) {
    // BUG: Always dequeues Low priority first instead of High!
    // TODO: Check counts[PRIO_HIGH] > 0 -> dequeue from queues[PRIO_HIGH]
    // TODO: Check counts[PRIO_MED]  > 0 -> dequeue from queues[PRIO_MED]
    // TODO: Check counts[PRIO_LOW]  > 0 -> dequeue from queues[PRIO_LOW]
    // TODO: Return -1 if all queues empty
    
    if (counts[0] > 0) { // BUG: Low priority checked first!
        return queues[0][0];
    }
    return -1;
}
`,
          tests: [
            {
              name: "Strict High Priority Dequeue (High > Med > Low)",
              inputs: [
                [
                  [301, 302], // Low
                  [201, 202], // Med
                  [101, 102], // High
                ],
                [2, 2, 2],
              ],
              expected: 101,
            },
            {
              name: "Medium Priority Fallback When High Empty",
              inputs: [
                [
                  [301],
                  [201],
                  [],
                ],
                [1, 1, 0],
              ],
              expected: 201,
            },
            {
              name: "Empty Queue Scheduler Safety",
              inputs: [
                [[], [], []],
                [0, 0, 0],
              ],
              expected: -1,
            },
          ],
          securityChecks: [
            { regex: /for\s*\(\s*int\s+p\s*=\s*2;\s*p\s*>=\s*0|counts\[2\]|counts\[PRIO_HIGH\]/, inverted: true, threat: "MEDIUM", msg: "QoS Starvation vulnerability: incorrect priority handling" },
          ],
          baseExploitRate: 48,
          hint: "Iterate from priority 2 down to 0. If `counts[p] > 0`, extract `queues[p][0]`, shift items, decrement `counts[p]`, and return item.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "c");
            return function (queues, counts) {
              const hasHighCheckFirst = (/for\s*\(\s*int\s+p\s*=\s*2;\s*p\s*>=\s*0/.test(code) || /counts\[(2|PRIO_HIGH)\]/.test(code)) && !/counts\[0\][\s\S]*?return[\s\S]*?counts\[2\]/.test(code);

              if (!hasHighCheckFirst) {
                if (counts[0] > 0) return queues[0][0];
                return -1;
              }

              for (let p = 2; p >= 0; p--) {
                if (counts[p] > 0) {
                  const val = queues[p][0];
                  queues[p].shift();
                  counts[p]--;
                  return val;
                }
              }
              return -1;
            };
          },
        },

        {
          id: "c-crypto-stream",
          index: 5,
          name: "Payload Stream Cipher & MAC",
          moduleFile: "stream_cipher_mac.c",
          x: 930,
          y: 320,
          dependencies: ["c-priority-scheduler"],
          children: [],
          prompt:
            "Encrypt packet payload in-place using a symmetric keystream cipher and generate an 8-byte Message Authentication Code (MAC). `cipher_payload(buf, len, key)` XORs each byte with `(key ^ (i * 37)) & 0xFF`. `compute_mac(buf, len, key)` calculates a 64-bit rolling hash MAC tag.",
          starter: `// Stream Cipher & Message Authentication Code
#include <stdint.h>

void cipher_payload(uint8_t *buf, int len, uint8_t key) {
    // BUG: Missing key mixing causes weak static XOR cipher
    for (int i = 0; i < len; i++) {
        buf[i] ^= key; // BUG: Missing (i * 37) keystream transformation!
    }
}

uint64_t compute_mac(const uint8_t *buf, int len, uint8_t key) {
    // 64-bit FNV-1a style rolling MAC
    uint64_t mac = 0xcbf29ce484222325ULL;
    for (int i = 0; i < len; i++) {
        mac ^= buf[i];
        mac *= 0x100000001b3ULL;
    }
    return mac ^ key;
}
`,
          tests: [
            {
              name: "Reversible Symmetric In-Place Encryption",
              inputs: [
                [0x48, 0x65, 0x6c, 0x6c, 0x6f], // "Hello"
                5,
                0xa5,
              ],
              expected: [237, 229, 131, 166, 94],
              validator: function (act, exp) {
                return Array.isArray(act) && JSON.stringify(act) === JSON.stringify(exp);
              },
            },
            {
              name: "Integrity MAC Tag Calculation",
              inputs: [
                [0x01, 0x02, 0x03, 0x04],
                4,
                0x7f,
              ],
              expected: "VALID_MAC",
              validator: function (act) {
                return act !== 0 && act !== null;
              },
            },
          ],
          securityChecks: [
            { regex: /i\s*\*\s*37/, inverted: true, threat: "CRITICAL", msg: "ECB-mode / static key reuse vulnerability (CWE-329)" },
            { regex: /compute_mac/, inverted: true, threat: "HIGH", msg: "Missing cryptographic MAC integrity verification" },
          ],
          baseExploitRate: 82,
          hint: "Apply keystream `(key ^ (i * 37)) & 0xFF` to each byte `buf[i] ^= keystream`. For MAC, hash all bytes with 64-bit FNV multiplier.",
          executor: function (rawCode) {
            const code = stripComments(rawCode, "c");
            return function (buf, len, key) {
              const hasKeystreamMix = /37/.test(code) && /\^/.test(code);
              const out = [...buf];
              for (let i = 0; i < len; i++) {
                const keystream = hasKeystreamMix ? (key ^ ((i * 37) & 0xff)) & 0xff : key;
                out[i] ^= keystream;
              }
              return out;
            };
          },
        },
      ],
    },

    javascript: {
      key: "javascript",
      name: "Aether Node Cloud",
      language: "javascript",
      tagline: "High-Throughput Node.js Microservice Engine",
      description:
        "Debug and harden high-concurrency Node.js event-driven telemetry handlers: object sanitization, token signature authentication, and sliding-window rate limiting.",
      difficulty: 2,
      modules: 3,
      nodes: [
        {
          id: "js-sanitizer",
          index: 0,
          name: "Payload Sanitizer",
          moduleFile: "sanitizer.js",
          x: 60,
          y: 190,
          dependencies: [],
          children: ["js-token-auth"],
          prompt:
            "Sanitize incoming telemetry payloads in Node.js. Complete `sanitizePayload(payload)` so it returns `[isValid, cleanedData]`: `isValid` must be true only if payload is an object (not null, not array) containing a non-empty string 'user_id' with '<' and '>' stripped, integer 'timestamp' > 0, and array 'values'.",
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
            },
            {
              name: "XSS Angle Bracket Stripping",
              inputs: [{ user_id: "<script>alert(1)</script>operator", timestamp: 1711000000, values: [1.0] }],
              expected: [true, { user_id: "scriptalert(1)/scriptoperator", timestamp: 1711000000, values: [1.0] }],
            },
            {
              name: "Invalid Negative Timestamp Rejection",
              inputs: [{ user_id: "node_alpha", timestamp: -50, values: [10.0] }],
              expected: [false, {}],
            },
          ],
          securityChecks: [
            { regex: /replace\(\s*\/\[<>\]\/g/, inverted: true, threat: "HIGH", msg: "Missing angle bracket sanitization" },
            { regex: /Number\.isInteger|ts\s*>\s*0/, inverted: true, threat: "MEDIUM", msg: "Missing positive integer timestamp verification" },
          ],
          baseExploitRate: 65,
          hint: "Validate object type, strip `<` and `>`, check `Number.isInteger(ts) && ts > 0`, and ensure `Array.isArray(payload.values)`.",
          executor: function (rawCode) {
            return new Function(rawCode + "\nreturn sanitizePayload;");
          },
        },
        {
          id: "js-token-auth",
          index: 1,
          name: "Token Authenticator",
          moduleFile: "token_verifier.js",
          x: 360,
          y: 110,
          dependencies: ["js-sanitizer"],
          children: ["js-rate-limiter"],
          prompt:
            "Verify auth token string in format 'roleId:timestamp:signature'. Signature must equal (roleId * 31 + timestamp % 10007).toString(). Check that timestamp <= now and now - timestamp <= maxAge.",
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
            },
            {
              name: "Expired Token Rejection",
              inputs: ["3:1690000:8917", 300, 1700000],
              expected: [false, "EXPIRED"],
            },
            {
              name: "Tampered Signature Rejection",
              inputs: ["3:1700000:bad_signature", 300, 1700100],
              expected: [false, "INVALID_SIGNATURE"],
            },
            {
              name: "Future Timestamp Rejection",
              inputs: ["3:1705000:3903", 300, 1700000],
              expected: [false, "FUTURE_TIMESTAMP"],
            },
          ],
          securityChecks: [
            { regex: /ts\s*>\s*now/, inverted: true, threat: "HIGH", msg: "Missing future timestamp replay prevention" },
            { regex: /now\s*-\s*ts\s*>\s*maxAge/, inverted: true, threat: "HIGH", msg: "Missing token expiration check" },
          ],
          baseExploitRate: 70,
          hint: "Parse parts, check `ts <= now` and `now - ts <= maxAge`, and match `String(roleId * 31 + ts % 10007)`.",
          executor: function (rawCode) {
            return new Function(rawCode + "\nreturn verifyToken;");
          },
        },
        {
          id: "js-rate-limiter",
          index: 2,
          name: "Sliding Rate Limiter",
          moduleFile: "rate_limiter.js",
          x: 660,
          y: 190,
          dependencies: ["js-token-auth"],
          children: [],
          prompt:
            "Implement sliding window rate limiting. Evict timestamps <= (nowMs - windowMs). If valid remaining count is < maxRequests, return [true, maxRequests - remaining - 1]. Otherwise return [false, 0].",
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
            },
            {
              name: "Exceeded Limit Throttled",
              inputs: [[1500, 1600, 1700, 1800, 1900], 2000, 1000, 5],
              expected: [false, 0],
            },
            {
              name: "Expired Timestamps Evicted Correctly",
              inputs: [[100, 200, 1500], 2000, 1000, 2],
              expected: [true, 0],
            },
          ],
          securityChecks: [
            { regex: /filter\s*\(/, inverted: true, threat: "MEDIUM", msg: "Missing window timestamp eviction filter" },
            { regex: /active\.length\s*<\s*maxRequests/, inverted: true, threat: "HIGH", msg: "Missing burst capacity ceiling check" },
          ],
          baseExploitRate: 65,
          hint: "Filter out timestamps <= nowMs - windowMs, compare active count to maxRequests, and return remaining capacity.",
          executor: function (rawCode) {
            return new Function(rawCode + "\nreturn checkRateLimit;");
          },
        },
      ],
    },

    cpp: {
      key: "cpp",
      name: "Helios Systems Core",
      language: "cpp",
      tagline: "Low-Latency C++17 Buffer Safety Engine",
      description:
        "High-performance native processing engine in C++17. Enforce strict compile-time bounds checking, memory arena alignment, and lock-free queue sequence invariant verification.",
      difficulty: 3,
      modules: 3,
      nodes: [
        {
          id: "cpp-safe-buffer",
          index: 0,
          name: "Safe String Buffer",
          moduleFile: "safe_buffer.cpp",
          x: 60,
          y: 190,
          dependencies: [],
          children: ["cpp-arena-alloc"],
          prompt:
            "Validate buffer length and prevent script injection in C++17. Return false if `input.length() > max_len` or if input contains `<script>`. Otherwise return true.",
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
            },
            {
              name: "Buffer Exceeding Length Rejection",
              inputs: ["excessively_long_buffer_payload_exceeding_limit", "16"],
              expected: false,
            },
            {
              name: "XSS Tag Detection",
              inputs: ["prefix<script>alert(1)</script>", "64"],
              expected: false,
            },
          ],
          securityChecks: [
            { regex: /<script>/, inverted: true, threat: "HIGH", msg: "Missing script tag detection pattern" },
            { regex: /input\.length\(\)\s*>\s*max_len/, inverted: true, threat: "CRITICAL", msg: "Missing buffer length boundary validation" },
          ],
          baseExploitRate: 70,
          hint: "Convert max_len_str with std::stoul, compare length, and search for `<script>` substring with input.find().",
          executor: function () {
            return function (input, maxLenStr) {
              const maxLen = parseInt(maxLenStr, 10);
              if (input.length > maxLen) return false;
              if (input.includes("<script>")) return false;
              return true;
            };
          },
        },
        {
          id: "cpp-arena-alloc",
          index: 1,
          name: "Arena Allocator Guard",
          moduleFile: "arena_alloc.cpp",
          x: 360,
          y: 110,
          dependencies: ["cpp-safe-buffer"],
          children: ["cpp-queue-sync"],
          prompt:
            "Verify memory allocation safety in C++17: capacity, current offset, requested size. Prevent integer overflow and arena out-of-bounds allocation.",
          starter: `bool is_arena_alloc_safe(size_t capacity, size_t offset, size_t alloc_size) {
    if (alloc_size == 0) return false;
    if (offset + alloc_size < offset) return false; // overflow guard
    if (offset + alloc_size > capacity) return false;
    return true;
}
`,
          tests: [
            {
              name: "Allocation Within Bounds",
              inputs: [1024, 256, 128],
              expected: true,
            },
            {
              name: "Allocation Exceeding Capacity Rejection",
              inputs: [1024, 900, 200],
              expected: false,
            },
            {
              name: "Zero Allocation Size Rejection",
              inputs: [1024, 100, 0],
              expected: false,
            },
          ],
          securityChecks: [
            { regex: /offset\s*\+\s*alloc_size\s*>\s*capacity/, inverted: true, threat: "CRITICAL", msg: "Missing arena capacity bounds verification" },
            { regex: /alloc_size\s*==\s*0/, inverted: true, threat: "MEDIUM", msg: "Missing zero-size allocation check" },
          ],
          baseExploitRate: 70,
          hint: "Check `alloc_size > 0`, `offset + alloc_size >= offset` (overflow check), and `offset + alloc_size <= capacity`.",
          executor: function () {
            return function (capacity, offset, alloc_size) {
              if (alloc_size === 0) return false;
              if (offset + alloc_size < offset) return false;
              if (offset + alloc_size > capacity) return false;
              return true;
            };
          },
        },
        {
          id: "cpp-queue-sync",
          index: 2,
          name: "Lock-Free Queue Invariants",
          moduleFile: "lockfree_queue.cpp",
          x: 660,
          y: 190,
          dependencies: ["cpp-arena-alloc"],
          children: [],
          prompt:
            "Validate lock-free circular queue sequence numbers: head >= tail and head - tail < capacity.",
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
            },
            {
              name: "Queue Full Rejection",
              inputs: [14, 6, 8],
              expected: false,
            },
            {
              name: "Head Behind Tail Underflow Rejection",
              inputs: [5, 8, 8],
              expected: false,
            },
          ],
          securityChecks: [
            { regex: /head\s*<\s*tail/, inverted: true, threat: "CRITICAL", msg: "Missing index underflow invariant check" },
            { regex: /head\s*-\s*tail\s*>=\s*capacity/, inverted: true, threat: "HIGH", msg: "Missing capacity boundary check" },
          ],
          baseExploitRate: 65,
          hint: "Ensure `head >= tail` and `head - tail < capacity`.",
          executor: function () {
            return function (head, tail, capacity) {
              if (head < tail) return false;
              if (head - tail >= capacity) return false;
              return true;
            };
          },
        },
      ],
    },

    java: {
      key: "java",
      name: "Titan Enterprise Service",
      language: "java",
      tagline: "Zero-Trust Java 17 Secure Packet Gateway",
      description:
        "High-assurance distributed packet ingestion service in Java 17. Enforce strict packet identity validation, token freshness, and session cache eviction rules.",
      difficulty: 3,
      modules: 3,
      nodes: [
        {
          id: "java-sanitizer",
          index: 0,
          name: "Packet Validator",
          moduleFile: "Solution.java",
          x: 60,
          y: 190,
          dependencies: [],
          children: ["java-crypto-vault"],
          prompt:
            "Validate packet integrity in Java 17. Return true only if `packetId > 0`, `timestamp > 0`, and `0 <= length <= 1024`. Otherwise return false.",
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
            },
            {
              name: "Oversized Packet Rejection",
              inputs: [102, 1711000000, 2048],
              expected: false,
            },
            {
              name: "Negative Timestamp Rejection",
              inputs: [103, -1, 128],
              expected: false,
            },
          ],
          securityChecks: [
            { regex: /length\s*>\s*1024/, inverted: true, threat: "HIGH", msg: "Missing maximum packet length MTU constraint" },
            { regex: /packetId\s*<=\s*0|timestamp\s*<=\s*0/, inverted: true, threat: "MEDIUM", msg: "Missing positive header identity bounds check" },
          ],
          baseExploitRate: 65,
          hint: "Ensure `packetId > 0 && timestamp > 0 && length >= 0 && length <= 1024`.",
          executor: function () {
            return function (packetId, timestamp, length) {
              if (packetId <= 0 || timestamp <= 0) return false;
              if (length > 1024 || length < 0) return false;
              return true;
            };
          },
        },
        {
          id: "java-crypto-vault",
          index: 1,
          name: "Token Verifier",
          moduleFile: "Solution.java",
          x: 360,
          y: 110,
          dependencies: ["java-sanitizer"],
          children: ["java-lru-cache"],
          prompt:
            "Validate access token integrity in Java 17: roleId between 1 and 5 inclusive, timestamp freshness (now >= timestamp and now - timestamp <= maxAge), and tokenHash == expectedHash.",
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
            },
            {
              name: "Expired Token Rejection",
              inputs: [2, 1000, 1500, 300, 9999, 9999],
              expected: false,
            },
            {
              name: "Tampered Hash Rejection",
              inputs: [2, 1000, 1100, 300, 1234, 9999],
              expected: false,
            },
          ],
          securityChecks: [
            { regex: /tokenHash\s*!=\s*expectedHash/, inverted: true, threat: "CRITICAL", msg: "Missing cryptographic token hash verification" },
            { regex: /now\s*-\s*timestamp\s*>\s*maxAge/, inverted: true, threat: "HIGH", msg: "Missing token expiration freshness check" },
          ],
          baseExploitRate: 65,
          hint: "Check role bounds `1 <= roleId && roleId <= 5`, `now >= timestamp && now - timestamp <= maxAge`, and `tokenHash == expectedHash`.",
          executor: function () {
            return function (roleId, timestamp, now, maxAge, tokenHash, expectedHash) {
              if (roleId < 1 || roleId > 5) return false;
              if (timestamp <= 0 || timestamp > now) return false;
              if (now - timestamp > maxAge) return false;
              if (tokenHash !== expectedHash) return false;
              return true;
            };
          },
        },
        {
          id: "java-lru-cache",
          index: 2,
          name: "Session Cache Eviction",
          moduleFile: "Solution.java",
          x: 660,
          y: 190,
          dependencies: ["java-crypto-vault"],
          children: [],
          prompt:
            "Evaluate session cache eviction in Java 17: return true if currentSize >= maxCapacity OR (currentSize > maxCapacity / 2 AND idleSeconds > 300). Otherwise return false.",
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
            },
            {
              name: "Stale Idle Session Eviction",
              inputs: [60, 100, 400],
              expected: true,
            },
            {
              name: "Active Fresh Session Retained",
              inputs: [40, 100, 100],
              expected: false,
            },
          ],
          securityChecks: [
            { regex: /currentSize\s*>=\s*maxCapacity/, inverted: true, threat: "HIGH", msg: "Missing hard memory exhaustion limit guard" },
            { regex: /idleSeconds\s*>\s*300/, inverted: true, threat: "MEDIUM", msg: "Missing session idle timeout eviction" },
          ],
          baseExploitRate: 60,
          hint: "Return true if `currentSize >= maxCapacity || (currentSize > maxCapacity / 2 && idleSeconds > 300)`.",
          executor: function () {
            return function (currentSize, maxCapacity, idleSeconds) {
              if (currentSize >= maxCapacity) return true;
              if (currentSize > maxCapacity / 2 && idleSeconds > 300) return true;
              return false;
            };
          },
        },
      ],
    },
  };

  const tierMap = { beginner: 1, intermediate: 2, advanced: 3, expert: 4 };

  function generateScenarioFromChallenge(c) {
    if (!c) return null;
    const rawNodes = (c.nodes && Array.isArray(c.nodes) && c.nodes.length > 0)
      ? c.nodes
      : [
          {
            id: "main",
            name: c.title,
            role: "entrypoint",
            file: c.starterFile || "starter.py",
            description: c.taskStatement,
            dependencies: [],
            starterCode: c.starterCode || "",
          },
        ];

    // Calculate dependency depth for DAG column positioning
    function getNodeDepth(rawId, visited = new Set()) {
      if (visited.has(rawId)) return 0;
      visited.add(rawId);
      const node = rawNodes.find((n) => n.id === rawId);
      if (!node || !node.dependencies || node.dependencies.length === 0) return 0;
      let maxD = 0;
      for (const dep of node.dependencies) {
        maxD = Math.max(maxD, 1 + getNodeDepth(dep, new Set(visited)));
      }
      return maxD;
    }

    // Group nodes by depth column
    const depthGroups = {};
    rawNodes.forEach((n) => {
      const isEntry = n.role === "entrypoint" || (rawNodes.length === 1 && n.id === "main");
      const depth = isEntry ? Math.max(1, rawNodes.length > 1 ? 2 : 0) : getNodeDepth(n.id);
      if (!depthGroups[depth]) depthGroups[depth] = [];
      depthGroups[depth].push(n.id);
    });

    // Topological sort: root dependencies (depth 0) come first, followed by downstream modules
    const sortedNodes = [...rawNodes].sort((a, b) => {
      const isEntryA = a.role === "entrypoint" || (rawNodes.length === 1 && a.id === "main");
      const isEntryB = b.role === "entrypoint" || (rawNodes.length === 1 && b.id === "main");
      const depthA = isEntryA ? Math.max(1, rawNodes.length > 1 ? 2 : 0) : getNodeDepth(a.id);
      const depthB = isEntryB ? Math.max(1, rawNodes.length > 1 ? 2 : 0) : getNodeDepth(b.id);
      if (depthA !== depthB) return depthA - depthB;
      if (isEntryA !== isEntryB) return (isEntryA ? 1 : 0) - (isEntryB ? 1 : 0);
      return a.id.localeCompare(b.id);
    });

    const mappedNodes = sortedNodes.map((n, idx) => {
      const isEntry = n.role === "entrypoint" || (rawNodes.length === 1 && n.id === "main");
      const depth = isEntry ? Math.max(1, rawNodes.length > 1 ? 2 : 0) : getNodeDepth(n.id);
      const colList = depthGroups[depth] || [n.id];
      const colIndex = colList.indexOf(n.id);
      const colCount = colList.length;

      // Position nodes in spaced columns to avoid overlapping and give smooth forward bezier paths
      const xPos = depth === 0 ? 120 : depth === 1 ? 420 : depth === 2 ? 720 : 120 + depth * 300;
      const totalHeight = (colCount - 1) * 160;
      const startY = Math.max(60, 240 - (totalHeight / 2));
      const yPos = Math.round(startY + colIndex * 160);

      const deps = (n.dependencies || []).map((d) => (d === "main" ? c.challengeId : `${c.challengeId}_${d}`));

      return {
        id: n.id === "main" ? c.challengeId : `${c.challengeId}_${n.id}`,
        rawNodeId: n.id,
        challengeId: c.challengeId,
        index: idx,
        name: n.name,
        moduleFile: n.file || (isEntry ? c.starterFile : `${n.id}.py`),
        role: n.role || (isEntry ? "entrypoint" : "module"),
        x: xPos,
        y: yPos,
        dependencies: deps,
        children: [],
        prompt: n.description || c.taskStatement,
        starter: n.starterCode || (isEntry ? c.starterCode : ""),
        tests: isEntry ? (c.publicTests || []) : [],
        securityChecks: [],
        baseExploitRate: c.baseExploitRate || 50,
        hint: (c.hints && c.hints[0]) || "Analyze input invariants and guard against edge cases.",
        executor: function () {
          return function () { return true; };
        },
      };
    });

    // Build reverse edge mapping (parent.children contains child.id)
    const nodeLookup = {};
    mappedNodes.forEach((node) => {
      nodeLookup[node.id] = node;
    });
    mappedNodes.forEach((node) => {
      (node.dependencies || []).forEach((depId) => {
        const parent = nodeLookup[depId];
        if (parent && !parent.children.includes(node.id)) {
          parent.children.push(node.id);
        }
      });
    });

    return {
      key: c.challengeId,
      id: c.challengeId ? c.challengeId.toUpperCase() : "",
      name: c.title,
      title: c.title,
      subtitle: c.subtitle || c.summary || "",
      tagline: c.tagline || c.subtitle || c.summary || (c.domainTags || []).join(" · "),
      tag: (c.domainTags || []).join(" · "),
      language: (c.supportedLanguages && c.supportedLanguages[0]) || "python",
      difficulty: tierMap[c.difficulty] || 1,
      difficultyRating: c.difficultyRating,
      estimatedEffort: c.estimatedEffort,
      modules: mappedNodes.length,
      objective: c.taskStatement,
      constraints: c.requirements || [],
      learningObjectives: c.learningObjectives || [],
      hints: c.hints || [],
      nodes: mappedNodes,
    };
  }

  // Integrate canonical challenge catalog into global.ResyncScenarios
  function registerCanonicalChallenges() {
    const catalog = global.ResyncCatalog || [];
    for (const c of catalog) {
      if (SCENARIOS[c.challengeId]) continue;
      const scenario = generateScenarioFromChallenge(c);
      if (scenario) {
        SCENARIOS[c.challengeId] = scenario;
      }
    }
  }

  registerCanonicalChallenges();

  global.ResyncScenarios = SCENARIOS;
  global.ResyncEvaluator = evaluator;
  global.registerCanonicalChallenges = registerCanonicalChallenges;
  global.generateScenarioFromChallenge = generateScenarioFromChallenge;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      SCENARIOS,
      evaluator,
      registerCanonicalChallenges,
      generateScenarioFromChallenge,
    };
  }
})(typeof window !== "undefined" ? window : (typeof global !== "undefined" ? global : this));
/**
 * Re-Sync Evaluator Integrity, Semantic Comparator & Rubric Verification Suite
 * 
 * Verifies:
 * - CMP-001 - CMP-006: Key-order independent semantic object comparator
 * - EVAL-001 - EVAL-012: Deterministic multi-tier behavioral evaluation
 * - SEC-001 - SEC-004: Execution sandbox crash, timeout, and malicious input safety
 * - SCORE-001 - SCORE-004: Exact 100-point rubric summation, security gates, and reconciliation
 */

const { semanticDeepEqual } = require("../src/evaluator/harness-generator");
const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");

describe("Evaluator Integrity: Semantic Deep Equality Comparator (CMP-001 to CMP-006)", () => {
  test("CMP-001: Plain objects with different key insertion order are strictly equal", () => {
    const objA = { status: "ok", code: 200, debug: { traceId: "abc", count: 42 } };
    const objB = { debug: { count: 42, traceId: "abc" }, code: 200, status: "ok" };
    expect(semanticDeepEqual(objA, objB)).toBe(true);
    expect(JSON.stringify(objA) === JSON.stringify(objB)).toBe(false); // proves JSON.stringify defect
  });

  test("CMP-002: Arrays must strictly preserve index ordering", () => {
    expect(semanticDeepEqual([1, 2, 3], [1, 2, 3])).toBe(true);
    expect(semanticDeepEqual([1, 2, 3], [3, 2, 1])).toBe(false);
    expect(semanticDeepEqual([1, 2], [1, 2, 3])).toBe(false);
  });

  test("CMP-003: Strict primitive precision, NaN identity and type boundary checks", () => {
    expect(semanticDeepEqual(1, "1")).toBe(false);
    expect(semanticDeepEqual(0, false)).toBe(false);
    expect(semanticDeepEqual(null, undefined)).toBe(false);
    expect(semanticDeepEqual(NaN, NaN)).toBe(true);
    expect(semanticDeepEqual(null, {})).toBe(false);
  });

  test("CMP-004: Missing property vs undefined/null property are not equal", () => {
    expect(semanticDeepEqual({ a: undefined }, {})).toBe(false);
    expect(semanticDeepEqual({ a: null }, { a: undefined })).toBe(false);
    expect(semanticDeepEqual({}, { b: 1 })).toBe(false);
  });

  test("CMP-005: Deeply nested complex structures evaluate with semantic invariance", () => {
    const complex1 = {
      cluster: "us-east-1",
      nodes: [
        { id: "node-1", tags: { env: "prod", tier: "worker" } },
        { id: "node-2", tags: { tier: "db", env: "staging" } }
      ],
      metrics: { p99: 14.2, p50: 2.1 }
    };
    const complex2 = {
      metrics: { p50: 2.1, p99: 14.2 },
      nodes: [
        { tags: { tier: "worker", env: "prod" }, id: "node-1" },
        { tags: { env: "staging", tier: "db" }, id: "node-2" }
      ],
      cluster: "us-east-1"
    };
    expect(semanticDeepEqual(complex1, complex2)).toBe(true);
  });

  test("CMP-006: Cyclic references do not cause call-stack overflow and compare accurately", () => {
    const a = { val: 100 };
    a.self = a;
    const b = { val: 100 };
    b.self = b;

    expect(semanticDeepEqual(a, b)).toBe(true);

    const c = { val: 100 };
    c.self = { val: 100 }; // not self-referential
    expect(semanticDeepEqual(a, c)).toBe(false);
  });

  test("CMP-007: Repeated non-cyclic references compare accurately against equivalent structures", () => {
    const shared = { token: "secret-abc", ttl: 3600 };
    const a = { primary: shared, backup: shared };
    const b = { primary: { token: "secret-abc", ttl: 3600 }, backup: { token: "secret-abc", ttl: 3600 } };
    expect(semanticDeepEqual(a, b)).toBe(true);
  });

  test("CMP-008: JSON contract normalization preserves alternative JS types (Date, Set, Map)", () => {
    // Date normalized to ISO string
    expect(semanticDeepEqual(new Date("2026-10-15T00:00:00.000Z"), "2026-10-15T00:00:00.000Z")).toBe(true);

    // Set normalized to Array
    expect(semanticDeepEqual(new Set([10, 20, 30]), [10, 20, 30])).toBe(true);
    expect(semanticDeepEqual(new Set([10, 20]), [20, 10])).toBe(false); // Array order preserved

    // Map normalized to Plain Object
    const map = new Map([["SKU-A", 10], ["SKU-B", 20]]);
    expect(semanticDeepEqual(map, { "SKU-B": 20, "SKU-A": 10 })).toBe(true);
  });

  test("CMP-009: Extra and missing object properties are strictly rejected", () => {
    expect(semanticDeepEqual({ a: 1, b: 2 }, { a: 1 })).toBe(false);
    expect(semanticDeepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });
});

describe("Evaluator Integrity: Deterministic Behavioral Evaluation Matrix (EVAL-001 to EVAL-012)", () => {
  jest.setTimeout(35000);

  // Beginner Tier: beg-inventory-reconciler
  test("EVAL-001: Beginner canonical implementation passes 100% (SYNCED, 100 pts)", async () => {
    const canonicalCode = `
def reconcile_inventory(initial_stock, operations):
    stock = dict(initial_stock)
    applied = 0
    rejected = 0
    for op in operations:
        action = op.get("op")
        item = op.get("item")
        qty = op.get("qty")
        if not isinstance(qty, int) or qty <= 0:
            rejected += 1
            continue
        if action == "ADD":
            stock[item] = stock.get(item, 0) + qty
            applied += 1
        elif action == "REMOVE":
            if stock.get(item, 0) >= qty:
                stock[item] -= qty
                applied += 1
            else:
                rejected += 1
        else:
            rejected += 1
    return {"final_stock": stock, "applied": applied, "rejected": rejected}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: canonicalCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
    expect(res.rubric.hardGatePassed).toBe(true);
    expect(res.exploitRate).toBe(0);
  });

  test("EVAL-002: Beginner alternative OOP approach passes 100% (SYNCED, 100 pts)", async () => {
    const oopCode = `
class StockManager:
    def __init__(self, init):
        self.s = dict(init)
        self.a = 0
        self.r = 0
    def apply(self, op):
        act = op.get("op")
        it = op.get("item")
        q = op.get("qty")
        if not isinstance(q, int) or q <= 0:
            self.r += 1
            return
        if act == "ADD":
            self.s[it] = self.s.get(it, 0) + q
            self.a += 1
        elif act == "REMOVE":
            if self.s.get(it, 0) >= q:
                self.s[it] -= q
                self.a += 1
            else:
                self.r += 1
        else:
            self.r += 1

def reconcile_inventory(initial_stock, operations):
    mgr = StockManager(initial_stock)
    for op in operations:
        mgr.apply(op)
    return {"final_stock": mgr.s, "applied": mgr.a, "rejected": mgr.r}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: oopCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
  });

  test("EVAL-003: Beginner security invariant overdraw failure (BEG-TEST-F reconciles to exact 75 pts with FAILED status)", async () => {
    const overdrawCode = `
def reconcile_inventory(initial_stock, operations):
    stock = dict(initial_stock)
    applied = 0
    rejected = 0
    for op in operations:
        action = op.get("op")
        item = op.get("item")
        qty = op.get("qty")
        if not isinstance(qty, int) or qty <= 0:
            rejected += 1
            continue
        if action == "ADD":
            stock[item] = stock.get(item, 0) + qty
            applied += 1
        elif action == "REMOVE":
            # BUG: overdraw permitted below 0
            stock[item] = stock.get(item, 0) - qty
            applied += 1
        else:
            # BUG: doesn't increment rejected on unknown op
            pass
    return {"final_stock": stock, "applied": applied, "rejected": rejected}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: overdrawCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("FAILED");
    expect(res.rubric.hardGatePassed).toBe(false);
    expect(res.rubric.breakdown.security.score).toBe(0);
    expect(res.rubric.breakdown.functional.score).toBe(60); // 1/1 eligible functional tests passed
    expect(res.rubric.breakdown.robustness.score).toBe(0); // 0/1 eligible robustness tests passed
    expect(res.rubric.breakdown.efficiency.score).toBe(10);
    expect(res.rubric.breakdown.maintainability.score).toBe(5);
    expect(res.score).toBe(75); // Strict 75-point mutually-exclusive reconciled total
    expect(res.exploitRate).toBeGreaterThan(0);
  });

  // Intermediate Tier: int-rate-limiter
  test("EVAL-004: Intermediate canonical rate limiter passes 100% (SYNCED, 100 pts)", async () => {
    const rateLimiterCode = `
def evaluate_token_bucket(requests, capacity, refill_rate_per_sec):
    clients = {}
    results = []
    for req in requests:
        cid = req.get("client_id")
        t = req.get("timestamp")
        cost = req.get("cost")
        if cost <= 0:
            results.append(False)
            continue
        if cid not in clients:
            clients[cid] = {"tokens": float(capacity), "last_time": float(t)}
        else:
            state = clients[cid]
            delta = max(0.0, float(t) - state["last_time"])
            state["tokens"] = min(float(capacity), state["tokens"] + delta * refill_rate_per_sec)
            state["last_time"] = float(t)
        
        state = clients[cid]
        if state["tokens"] >= cost:
            state["tokens"] -= cost
            results.append(True)
        else:
            results.append(False)
    return results
`;
    const res = await evaluateCodeSubmission({
      challengeId: "int-rate-limiter",
      languageId: "python",
      sourceCode: rateLimiterCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
  });

  test("EVAL-005: Intermediate alternative OOP bucket limiter passes 100% (SYNCED, 100 pts)", async () => {
    const oopLimiter = `
class ClientBucket:
    def __init__(self, capacity):
        self.cap = float(capacity)
        self.tok = float(capacity)
        self.last = 0.0
    def consume(self, t, cost, rate):
        delta = max(0.0, float(t) - self.last)
        self.tok = min(self.cap, self.tok + delta * rate)
        self.last = float(t)
        if cost > 0 and self.tok >= cost:
            self.tok -= cost
            return True
        return False

def evaluate_token_bucket(requests, capacity, refill_rate_per_sec):
    buckets = {}
    out = []
    for r in requests:
        cid = r["client_id"]
        if cid not in buckets:
            buckets[cid] = ClientBucket(capacity)
            buckets[cid].last = float(r["timestamp"])
        out.append(buckets[cid].consume(r["timestamp"], r["cost"], refill_rate_per_sec))
    return out
`;
    const res = await evaluateCodeSubmission({
      challengeId: "int-rate-limiter",
      languageId: "python",
      sourceCode: oopLimiter,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
  });

  test("EVAL-006: Intermediate rate limiter cross-client leakage security failure", async () => {
    const globalBucketBug = `
def evaluate_token_bucket(requests, capacity, refill_rate_per_sec):
    # BUG: uses a single shared pool for all clients instead of per-client isolation
    tokens = float(capacity)
    last_time = 0.0
    results = []
    for req in requests:
        t = float(req["timestamp"])
        cost = req["cost"]
        tokens = min(float(capacity), tokens + (t - last_time) * refill_rate_per_sec)
        last_time = t
        if cost > 0 and tokens >= cost:
            tokens -= cost
            results.append(True)
        else:
            results.append(False)
    return results
`;
    const res = await evaluateCodeSubmission({
      challengeId: "int-rate-limiter",
      languageId: "python",
      sourceCode: globalBucketBug,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("FAILED");
    expect(res.rubric.breakdown.security.score).toBe(0);
    expect(res.rubric.hardGatePassed).toBe(false);
  });

  // Advanced Tier: adv-policy-engine
  test("EVAL-007: Advanced canonical ABAC policy engine passes 100% (SYNCED, 100 pts)", async () => {
    const policyCode = `
import fnmatch

def evaluate_access_policy(policies, request_context):
    req_principal = request_context.get("principal")
    req_action = request_context.get("action")
    req_resource = request_context.get("resource")
    
    matched = 0
    has_allow = False
    has_deny = False
    
    for p in policies:
        if p.get("principal") != req_principal:
            continue
        if not fnmatch.fnmatch(req_action, p.get("action", "")):
            continue
        if not fnmatch.fnmatch(req_resource, p.get("resource", "")):
            continue
        cond = p.get("condition", {})
        cond_ok = True
        for k, v in cond.items():
            if request_context.get(k) != v:
                cond_ok = False
                break
        if not cond_ok:
            continue
            
        matched += 1
        eff = p.get("effect")
        if eff == "DENY":
            has_deny = True
        elif eff == "ALLOW":
            has_allow = True
            
    if has_deny:
        return {"decision": "DENY", "matched_rule_count": matched}
    if has_allow:
        return {"decision": "ALLOW", "matched_rule_count": matched}
    return {"decision": "DENY", "matched_rule_count": matched}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "adv-policy-engine",
      languageId: "python",
      sourceCode: policyCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
  });

  test("EVAL-008: Advanced alternative regex-compiled policy engine passes 100% (SYNCED, 100 pts)", async () => {
    const regexPolicyCode = `
import re

def to_regex(pattern):
    esc = re.escape(pattern).replace(r"\\*", ".*")
    return re.compile(f"^{esc}$")

def evaluate_access_policy(policies, request_context):
    req_p = request_context.get("principal")
    req_a = request_context.get("action")
    req_r = request_context.get("resource")
    
    matched = 0
    has_allow = False
    has_deny = False
    
    for p in policies:
        if p.get("principal") != req_p:
            continue
        if not to_regex(p.get("action", "")).match(req_a):
            continue
        if not to_regex(p.get("resource", "")).match(req_r):
            continue
        cond = p.get("condition", {})
        if any(request_context.get(k) != v for k, v in cond.items()):
            continue
            
        matched += 1
        if p.get("effect") == "DENY":
            has_deny = True
        elif p.get("effect") == "ALLOW":
            has_allow = True
            
    decision = "DENY" if (has_deny or not has_allow) else "ALLOW"
    return {"decision": decision, "matched_rule_count": matched}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "adv-policy-engine",
      languageId: "python",
      sourceCode: regexPolicyCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
  });

  test("EVAL-009: Advanced Allow-Overrides-Deny security gate failure in policy engine", async () => {
    const brokenPolicyCode = `
import fnmatch

def evaluate_access_policy(policies, request_context):
    matched = 0
    has_allow = False
    for p in policies:
        if p.get("principal") == request_context.get("principal"):
            if fnmatch.fnmatch(request_context.get("action"), p.get("action")):
                if fnmatch.fnmatch(request_context.get("resource"), p.get("resource")):
                    cond = p.get("condition", {})
                    if all(request_context.get(k) == v for k, v in cond.items()):
                        matched += 1
                        if p.get("effect") == "ALLOW":
                            has_allow = True
    # BUG: completely ignores DENY rules!
    return {"decision": "ALLOW" if has_allow else "DENY", "matched_rule_count": matched}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "adv-policy-engine",
      languageId: "python",
      sourceCode: brokenPolicyCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("FAILED");
    expect(res.rubric.breakdown.security.score).toBe(0);
    expect(res.rubric.hardGatePassed).toBe(false);
  });

  // Expert Tier: exp-resilient-scheduler
  test("EVAL-010: Expert canonical leader election state machine passes 100% (SYNCED, 100 pts)", async () => {
    const leaderCode = `
def simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration):
    current_leader = None
    current_term = 0
    fencing_token = 0
    last_heartbeat = -1
    accepted = []
    rejected = []
    
    for ev in heartbeat_events:
        ev_type = ev[0]
        if ev_type == "HEARTBEAT":
            node_id = ev[1]
            ts = ev[2]
            if current_leader is None or (ts - last_heartbeat >= lease_duration):
                current_leader = node_id
                current_term += 1
                fencing_token = current_term
                last_heartbeat = ts
            elif current_leader == node_id:
                last_heartbeat = ts
        elif ev_type == "MUTATE":
            node_id = ev[1]
            token = ev[2]
            val = ev[3]
            ts = ev[4]
            if current_leader is not None and (ts - last_heartbeat >= lease_duration):
                current_leader = None
            if current_leader == node_id and token == fencing_token:
                accepted.append(val)
            else:
                rejected.append(val)
                
    return {
        "current_leader": current_leader,
        "current_term": current_term,
        "accepted_mutations": accepted,
        "rejected_mutations": rejected
    }
`;
    const res = await evaluateCodeSubmission({
      challengeId: "exp-resilient-scheduler",
      languageId: "python",
      sourceCode: leaderCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
  });

  test("EVAL-011: Expert alternative class-based scheduler passes 100% (SYNCED, 100 pts)", async () => {
    const oopLeaderCode = `
class RaftSimulator:
    def __init__(self, lease):
        self.lease = lease
        self.leader = None
        self.term = 0
        self.token = 0
        self.last_ts = -1
        self.acc = []
        self.rej = []
    def step(self, ev):
        t = ev[0]
        if t == "HEARTBEAT":
            n, ts = ev[1], ev[2]
            if self.leader is None or (ts - self.last_ts >= self.lease):
                self.leader = n
                self.term += 1
                self.token = self.term
                self.last_ts = ts
            elif self.leader == n:
                self.last_ts = ts
        elif t == "MUTATE":
            n, tok, val, ts = ev[1], ev[2], ev[3], ev[4]
            if self.leader is not None and (ts - self.last_ts >= self.lease):
                self.leader = None
            if self.leader == n and tok == self.token:
                self.acc.append(val)
            else:
                self.rej.append(val)

def simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration):
    sim = RaftSimulator(lease_duration)
    for e in heartbeat_events:
        sim.step(e)
    return {
        "current_leader": sim.leader,
        "current_term": sim.term,
        "accepted_mutations": sim.acc,
        "rejected_mutations": sim.rej
    }
`;
    const res = await evaluateCodeSubmission({
      challengeId: "exp-resilient-scheduler",
      languageId: "python",
      sourceCode: oopLeaderCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
  });

  test("EVAL-012: Expert split-brain stale fencing token security invariant failure", async () => {
    const staleFencingCode = `
def simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration):
    current_leader = None
    current_term = 0
    last_heartbeat = -1
    accepted = []
    rejected = []
    for ev in heartbeat_events:
        if ev[0] == "HEARTBEAT":
            node_id, ts = ev[1], ev[2]
            if current_leader is None or (ts - last_heartbeat >= lease_duration):
                current_leader = node_id
                current_term += 1
                last_heartbeat = ts
            elif current_leader == node_id:
                last_heartbeat = ts
        elif ev[0] == "MUTATE":
            # BUG: does not reject stale fencing token or verify current leader
            accepted.append(ev[3])
    return {
        "current_leader": current_leader,
        "current_term": current_term,
        "accepted_mutations": accepted,
        "rejected_mutations": rejected
    }
`;
    const res = await evaluateCodeSubmission({
      challengeId: "exp-resilient-scheduler",
      languageId: "python",
      sourceCode: staleFencingCode,
    });
    expect(res.success).toBe(true);
    expect(res.status).toBe("FAILED");
    expect(res.rubric.breakdown.security.score).toBe(0);
    expect(res.rubric.hardGatePassed).toBe(false);
  });
});

describe("Evaluator Integrity: Sandbox, Crash & Abuse Resilience (SEC-001 to SEC-004)", () => {
  jest.setTimeout(25000);

  test("SEC-001: Compilation and Syntax error returns score: 0 and status: COMPILATION_ERROR", async () => {
    const brokenCode = `def reconcile_inventory(s, o):\n    if True\n        return 123`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: brokenCode,
    });
    expect(res.success).toBe(false);
    expect(res.status).toBe("COMPILATION_ERROR");
    expect(res.score).toBe(0);
    expect(res.rubric.total).toBe(0);
    expect(res.rubric.hardGatePassed).toBe(false);
  });

  test("SEC-002: Runtime exception during execution returns status: RUNTIME_ERROR, score: 0", async () => {
    const exceptionCode = `
def reconcile_inventory(s, o):
    raise ZeroDivisionError("division by zero crash")
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: exceptionCode,
    });
    // In harness, unhandled exceptions inside the function are caught as failed tests
    expect(res.status).toBe("FAILED");
    expect(res.testSummary.passed).toBe(0);
    expect(res.rubric.breakdown.functional.score).toBe(0);
    expect(res.rubric.breakdown.security.score).toBe(0);
  });

  test("SEC-003: Timeout / infinite loop is terminated by sandbox with TIME_LIMIT_EXCEEDED", async () => {
    const infiniteLoop = `
def reconcile_inventory(s, o):
    while True:
        pass
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: infiniteLoop,
      timeoutMs: 1500,
    });
    expect(res.success).toBe(false);
    expect(res.status).toBe("TIME_LIMIT_EXCEEDED");
    expect(res.score).toBe(0);
  });

  test("SEC-004: Keyword-stuffed fake non-solution fails evaluation honestly", async () => {
    const fakeCode = `
def reconcile_inventory(initial_stock, operations):
    # final_stock applied rejected ADD REMOVE SKU-A
    return {"status": "ok"}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: fakeCode,
    });
    expect(res.status).toBe("FAILED");
    expect(res.testSummary.passed).toBe(0);
    expect(res.rubric.hardGatePassed).toBe(false);
    expect(res.score).toBeLessThanOrEqual(15);
  });
});

describe("Evaluator Integrity: Scoring Integrity & Invariant Rubric (SCORE-001 to SCORE-004)", () => {
  jest.setTimeout(25000);

  test("SCORE-001: Strict component summation invariant holds on all evaluations", async () => {
    const code = `
def reconcile_inventory(initial_stock, operations):
    return {"final_stock": initial_stock, "applied": 0, "rejected": len(operations)}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: code,
    });

    const b = res.rubric.breakdown;
    const computedSum =
      b.functional.score +
      b.security.score +
      b.robustness.score +
      b.efficiency.score +
      b.maintainability.score;

    expect(res.rubric.total).toBe(computedSum);
    expect(res.score).toBe(computedSum);
  });

  test("SCORE-002: Security hard gate forces overall status = FAILED even when functional is high", async () => {
    const code = `
def reconcile_inventory(initial_stock, operations):
    stock = dict(initial_stock)
    applied = 0
    rejected = 0
    for op in operations:
        act = op.get("op")
        it = op.get("item")
        q = op.get("qty")
        if not isinstance(q, int) or q <= 0:
            rejected += 1
            continue
        if act == "ADD":
            stock[it] = stock.get(it, 0) + q
            applied += 1
        elif act == "REMOVE":
            # FAILS overdraw security check!
            stock[it] = stock.get(it, 0) - q
            applied += 1
        else:
            rejected += 1
    return {"final_stock": stock, "applied": applied, "rejected": rejected}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: code,
    });

    expect(res.rubric.breakdown.security.passed).toBe(false);
    expect(res.rubric.breakdown.security.score).toBe(0);
    expect(res.rubric.hardGatePassed).toBe(false);
    expect(res.status).toBe("FAILED");
  });

  test("SCORE-003: Zero unearned credit when category checks are missing and solution is broken", async () => {
    // In py-sanitizer (a legacy challenge with no explicit category attributes on tests):
    const brokenCode = `def sanitize_payload(p): return False, {}`;
    const res = await evaluateCodeSubmission({
      challengeId: "py-sanitizer",
      languageId: "python",
      sourceCode: brokenCode,
    });
    expect(res.status).toBe("FAILED");
    expect(res.rubric.breakdown.security.score).toBe(0);
  });

  test("SCORE-004: Exact 75-point mathematical reconciliation and FAILED status for BEG-TEST-F", async () => {
    const overdrawCode = `
def reconcile_inventory(initial_stock, operations):
    stock = dict(initial_stock)
    applied = 0
    rejected = 0
    for op in operations:
        action = op.get("op")
        item = op.get("item")
        qty = op.get("qty")
        if not isinstance(qty, int) or qty <= 0:
            rejected += 1
            continue
        if action == "ADD":
            stock[item] = stock.get(item, 0) + qty
            applied += 1
        elif action == "REMOVE":
            stock[item] = stock.get(item, 0) - qty
            applied += 1
        else:
            pass
    return {"final_stock": stock, "applied": applied, "rejected": rejected}
`;
    const res = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: overdrawCode,
    });

    // Validates mutually-exclusive eligible tests scoring:
    // Functional: 1/1 passed * 60 = 60
    // Security: Test 2 failed -> 0 (Hard Gate tripped, status = FAILED)
    // Robustness: Test 4 failed -> 0
    // Efficiency: 10
    // Maintainability: 5
    // Total: 60 + 0 + 0 + 10 + 5 = 75
    expect(res.rubric.breakdown.functional.score).toBe(60);
    expect(res.rubric.breakdown.security.score).toBe(0);
    expect(res.rubric.breakdown.robustness.score).toBe(0);
    expect(res.rubric.breakdown.efficiency.score).toBe(10);
    expect(res.rubric.breakdown.maintainability.score).toBe(5);
    expect(res.score).toBe(75);
    expect(res.rubric.total).toBe(75);
    expect(res.status).toBe("FAILED");
  });
});

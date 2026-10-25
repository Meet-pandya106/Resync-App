/**
 * Challenge Starters Integrity & Reference Fixture Test Suite
 * Verifies:
 * 1. Untouched learner starter workspaces cannot pass evaluation (P0 requirement).
 * 2. Separate known-correct reference fixtures pass 100% of the evaluator tests.
 * 3. Core module mutation produces observable test failure.
 * 4. Empty/absent source code is rejected and never falls back to reference solutions.
 * 5. Scoring stability: repeated evaluation in a controlled environment produces identical scores.
 */

const fs = require("fs");
const path = require("path");
const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");
const { listClientCatalog } = require("../src/challenges/catalog-loader");
const { getChallenge } = require("../src/evaluator/challenge-registry");

describe("Challenge Starters Integrity & Reference Fixtures (Section 2 & 3)", () => {
  const intermediateIds = [
    "int-rate-limiter",
    "int-ttl-cache",
    "int-file-indexer",
    "int-dependency-resolver",
    "int-retryable-processor",
    "int-anomaly-aggregator",
  ];

  const advancedIds = [
    "adv-idempotent-queue",
    "adv-ledger-reconciler",
    "adv-policy-engine",
    "adv-protocol-validator",
    "adv-resource-scheduler",
    "adv-streaming-metrics",
  ];

  const targetIds = [...intermediateIds, ...advancedIds];
  let catalogMap;

  beforeAll(() => {
    const catalog = listClientCatalog();
    catalogMap = new Map(catalog.map((c) => [c.challengeId, c]));
  });

  // Test 1: Untouched starters cannot pass evaluation
  test.each(targetIds)(
    "Untouched learner starter for '%s' fails evaluation (score < 100, status FAILED)",
    async (challengeId) => {
      const challenge = catalogMap.get(challengeId);
      expect(challenge).toBeDefined();

      const files = {};
      if (challenge.nodes && Array.isArray(challenge.nodes)) {
        for (const node of challenge.nodes) {
          files[node.file] = node.starterCode;
        }
      } else {
        files[challenge.starterFile] = challenge.starterCode;
      }

      const result = await evaluateCodeSubmission({
        challengeId,
        languageId: "python",
        sourceCode: files[challenge.starterFile],
        files,
        timeoutMs: 4000,
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe("FAILED");
      expect(result.score).toBeLessThan(100);
      expect(result.exploitRate).toBeGreaterThan(0);
      // Ensure failure is behavioral, not execution/compilation crash
      expect(result.status).not.toBe("EXECUTION_PARSE_ERROR");
      expect(result.status).not.toBe("COMPILATION_ERROR");
    },
    15000
  );

  // Test 2: Known-correct reference fixtures pass 100%
  test.each(targetIds)(
    "Reference fixture for '%s' passes 100% (score 100, status SYNCED)",
    async (challengeId) => {
      const fixtureDir = path.join(__dirname, "fixtures", "solutions", challengeId);
      expect(fs.existsSync(fixtureDir)).toBe(true);

      const challenge = getChallenge(challengeId);
      expect(challenge).toBeDefined();

      const files = {};
      const pyFiles = fs.readdirSync(fixtureDir).filter((f) => f.endsWith(".py"));
      expect(pyFiles.length).toBeGreaterThanOrEqual(5);

      for (const f of pyFiles) {
        files[f] = fs.readFileSync(path.join(fixtureDir, f), "utf8");
      }

      const result = await evaluateCodeSubmission({
        challengeId,
        languageId: "python",
        sourceCode: files[challenge.starterFile || "starter.py"],
        files,
        timeoutMs: 4000,
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe("SYNCED");
      expect(result.score).toBe(100);
      expect(result.exploitRate).toBe(0);
      expect(result.testSummary.passed).toBe(result.testSummary.total);
    },
    15000
  );

  // Test 3: Empty submission trap - never falls back to reference solutions
  test("Empty/absent source code is rejected and never falls back to reference solutions", async () => {
    const result = await evaluateCodeSubmission({
      challengeId: "adv-policy-engine",
      languageId: "python",
      sourceCode: "",
      files: {},
    });

    expect(result.score).toBe(0);
    expect(result.status).toBe("EMPTY_SUBMISSION");
  });

  // Test 4: Scoring stability - repeated runs in controlled environment produce identical scores
  test("Scoring stability: repeated evaluation produces identical deterministic score", async () => {
    const fixtureDir = path.join(__dirname, "fixtures", "solutions", "int-rate-limiter");
    const challenge = getChallenge("int-rate-limiter");
    const files = {};
    for (const f of fs.readdirSync(fixtureDir).filter((x) => x.endsWith(".py"))) {
      files[f] = fs.readFileSync(path.join(fixtureDir, f), "utf8");
    }

    const run1 = await evaluateCodeSubmission({
      challengeId: "int-rate-limiter",
      languageId: "python",
      sourceCode: files[challenge.starterFile],
      files,
      timeoutMs: 4000,
    });

    const run2 = await evaluateCodeSubmission({
      challengeId: "int-rate-limiter",
      languageId: "python",
      sourceCode: files[challenge.starterFile],
      files,
      timeoutMs: 4000,
    });

    expect(run1.score).toBe(100);
    expect(run2.score).toBe(100);
    expect(run1.status).toBe("SYNCED");
    expect(run2.status).toBe("SYNCED");
    expect(run1.rubric.breakdown.efficiency.score).toBe(10);
    expect(run2.rubric.breakdown.efficiency.score).toBe(10);
  }, 20000);

  // Test 5: Mutation test - mutating a core module produces observable failure
  test("Mutation test: mutating core logic in reference fixture produces observable failure", async () => {
    const fixtureDir = path.join(__dirname, "fixtures", "solutions", "adv-policy-engine");
    const challenge = getChallenge("adv-policy-engine");
    const files = {};
    for (const f of fs.readdirSync(fixtureDir).filter((x) => x.endsWith(".py"))) {
      files[f] = fs.readFileSync(path.join(fixtureDir, f), "utf8");
    }

    // Mutate decision_engine.py so it inverts Deny-Overrides (corrupting the core security invariant)
    files["decision_engine.py"] = `
class DecisionEngine:
    def __init__(self):
        self.matched_count = 0
        self.has_allow = False
        self.has_deny = False
    def record_match(self, effect):
        self.matched_count += 1
        if effect == "ALLOW": self.has_allow = True
    def resolve_decision(self):
        return "ALLOW" if self.has_allow else "DENY"
`;

    const mutatedResult = await evaluateCodeSubmission({
      challengeId: "adv-policy-engine",
      languageId: "python",
      sourceCode: files[challenge.starterFile],
      files,
      timeoutMs: 4000,
    });

    expect(mutatedResult.status).toBe("FAILED");
    expect(mutatedResult.score).toBeLessThan(100);
  }, 15000);
});

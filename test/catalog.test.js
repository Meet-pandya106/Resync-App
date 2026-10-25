/**
 * Re-Sync Catalog & Deterministic Evaluation Test Suite
 * Verifies catalog integrity, tier balance (6 per tier across 4 tiers),
 * starter code presence, client projection safety, and sandbox evaluation.
 */

const fs = require("fs");
const path = require("path");
const {
  loadAllChallenges,
  listClientCatalog,
  getChallenge,
  validateCatalogIntegrity,
  TIERS,
} = require("../src/challenges/catalog-loader");
const { getChallenge: getRegistryChallenge } = require("../src/evaluator/challenge-registry");
const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");

describe("Canonical Challenge Catalog", () => {
  test("Loads exactly 24 challenges across 4 tiers with 6 per tier", () => {
    const integrity = validateCatalogIntegrity();
    expect(integrity.valid).toBe(true);
    expect(integrity.errors).toEqual([]);
    expect(integrity.totalChallenges).toBe(24);

    for (const tier of TIERS) {
      expect(integrity.tierCounts[tier]).toBe(6);
    }
  });

  test("Every challenge manifest satisfies structural requirements", () => {
    const all = loadAllChallenges();
    expect(Object.keys(all).length).toBe(24);

    for (const [id, c] of Object.entries(all)) {
      expect(c.schemaVersion).toBe(1);
      expect(c.challengeId).toBe(id);
      expect(typeof c.title).toBe("string");
      expect(c.title.length).toBeGreaterThan(0);
      expect(TIERS).toContain(c.difficulty);
      expect(typeof c.difficultyRating).toBe("number");
      expect(typeof c.estimatedEffort).toBe("string");
      expect(Array.isArray(c.domainTags)).toBe(true);
      expect(c.domainTags.length).toBeGreaterThan(0);
      expect(typeof c.entryPoint).toBe("string");
      expect(typeof c.starterFile).toBe("string");
      expect(typeof c.taskStatement).toBe("string");
      expect(Array.isArray(c.learningObjectives)).toBe(true);
      expect(Array.isArray(c.requirements)).toBe(true);
      expect(Array.isArray(c.hints)).toBe(true);
      expect(c.rubric).toBeDefined();
      expect(c.rubric.functional).toBe(60);
      expect(c.rubric.security).toBe(15);
      expect(c.rubric.robustness).toBe(10);
      expect(c.rubric.efficiency).toBe(10);
      expect(c.rubric.maintainability).toBe(5);

      // Verify tests
      expect(Array.isArray(c.tests)).toBe(true);
      expect(c.tests.length).toBeGreaterThanOrEqual(3);

      const hasPublic = c.tests.some((t) => !t.isHidden);
      const hasHidden = c.tests.some((t) => t.isHidden);
      expect(hasPublic).toBe(true);
      expect(hasHidden).toBe(true);

      // Verify starter file exists
      const starterPath = path.join(c.challengeDir, c.starterFile);
      expect(fs.existsSync(starterPath)).toBe(true);
      expect(c.starterCode.length).toBeGreaterThan(20);
    }
  });

  test("Client catalog projection completely strips hidden tests and internal paths", () => {
    const clientCatalog = listClientCatalog();
    expect(clientCatalog.length).toBe(24);

    for (const c of clientCatalog) {
      expect(c.challengeDir).toBeUndefined();
      expect(c.tests).toBeUndefined();
      expect(Array.isArray(c.publicTests)).toBe(true);
      expect(c.publicTests.length).toBeGreaterThan(0);

      // Ensure no public test has isHidden property
      for (const t of c.publicTests) {
        expect(t.isHidden).toBeUndefined();
      }
    }

    const serialized = JSON.stringify(clientCatalog);
    expect(serialized.includes("isHidden")).toBe(false);
  });

  test("Evaluator Challenge Registry resolves canonical challenges by ID", () => {
    const begChallenge = getRegistryChallenge("beg-log-normalizer");
    expect(begChallenge).not.toBeNull();
    expect(begChallenge.id).toBe("beg-log-normalizer");
    expect(begChallenge.name).toBe("Log Stream Normalizer");
    expect(begChallenge.entryPoint).toBe("normalize_log_record");
    expect(begChallenge.tests.length).toBeGreaterThanOrEqual(3);

    const expChallenge = getRegistryChallenge("exp-resilient-scheduler");
    expect(expChallenge).not.toBeNull();
    expect(expChallenge.id).toBe("exp-resilient-scheduler");
    expect(expChallenge.difficulty).toBe("expert");
  });

  test("Evaluates valid Python solution for beg-inventory-reconciler to 100 points", async () => {
    const validCode = `
def reconcile_inventory(initial_stock, operations):
    if not isinstance(initial_stock, dict) or not isinstance(operations, list):
        return {"final_stock": {}, "applied": 0, "rejected": 0}
    
    stock = dict(initial_stock)
    applied = 0
    rejected = 0
    
    for op in operations:
        if not isinstance(op, dict):
            rejected += 1
            continue
        op_type = op.get("op")
        item = op.get("item")
        qty = op.get("qty")
        
        if not isinstance(qty, int) or qty <= 0:
            rejected += 1
            continue
            
        if op_type == "ADD":
            stock[item] = stock.get(item, 0) + qty
            applied += 1
        elif op_type == "REMOVE":
            curr = stock.get(item, 0)
            if curr >= qty:
                stock[item] = curr - qty
                applied += 1
            else:
                rejected += 1
        else:
            rejected += 1
            
    return {"final_stock": stock, "applied": applied, "rejected": rejected}
`;

    const result = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: validCode,
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe("SYNCED");
    expect(result.score).toBe(100);
    expect(result.rubric.breakdown.functional.score).toBe(60);
    expect(result.rubric.breakdown.security.score).toBe(15);
    expect(result.exploitRate).toBe(0);
    expect(result.testSummary.failed).toBe(0);
  }, 10000);

  test("Evaluates flawed Python solution failing security invariant with 0 security score", async () => {
    // Flawed: does not reject negative quantities or overdraws
    const flawedCode = `
def reconcile_inventory(initial_stock, operations):
    stock = dict(initial_stock or {})
    for op in (operations or []):
        item = op.get("item")
        qty = op.get("qty", 0)
        stock[item] = stock.get(item, 0) + qty
    return {"final_stock": stock, "applied": len(operations), "rejected": 0}
`;

    const result = await evaluateCodeSubmission({
      challengeId: "beg-inventory-reconciler",
      languageId: "python",
      sourceCode: flawedCode,
    });

    expect(result.status).toBe("FAILED");
    expect(result.rubric.breakdown.security.score).toBe(0);
    expect(result.score).toBeLessThan(60);
    expect(result.exploitRate).toBeGreaterThan(0);
  }, 10000);
});

/**
 * Test Suite: Multi-Node Interdependent Challenge Workspaces
 * Validates multi-node file unpacking, cross-module import resolution,
 * independent file editing, execution bundling, and DAG graph integrity.
 */

const request = require("supertest");
const app = require("../src/server");
const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");
const { getChallenge } = require("../src/evaluator/challenge-registry");
const { loadAllChallenges, listClientCatalog } = require("../src/challenges/catalog-loader");
const { generateScenarioFromChallenge } = require("../src/js/scenario-data");
const JavaAdapter = require("../src/runner/adapters/java-adapter");
const javaAdapter = new JavaAdapter();
const localSandbox = require("../src/runner/local-sandbox");
const path = require("path");
const fs = require("fs");

describe("Multi-Node Challenge Workspace Pipeline", () => {
  test("getChallenge correctly loads 3-node metadata and companion files for beg-log-normalizer", () => {
    const challenge = getChallenge("beg-log-normalizer");
    expect(challenge).toBeDefined();
    expect(challenge.nodes).toBeDefined();
    expect(challenge.nodes.length).toBe(3);

    const mainNode = challenge.nodes.find((n) => n.id === "main");
    const parserNode = challenge.nodes.find((n) => n.id === "log_parser");
    const sanitizerNode = challenge.nodes.find((n) => n.id === "sanitizer");

    expect(mainNode).toBeDefined();
    expect(mainNode.file).toBe("starter.py");
    expect(mainNode.dependencies).toEqual(expect.arrayContaining(["log_parser", "sanitizer"]));

    expect(parserNode).toBeDefined();
    expect(parserNode.file).toBe("log_parser.py");
    expect(parserNode.starterCode).toMatch(/parse_raw_log/);

    expect(sanitizerNode).toBeDefined();
    expect(sanitizerNode.file).toBe("sanitizer.py");
    expect(sanitizerNode.starterCode).toMatch(/clean_message/);
  });

  test("Evaluates beg-log-normalizer multi-node challenge with genuine cross-file imports", async () => {
    const res = await evaluateCodeSubmission({
      challengeId: "beg-log-normalizer",
    });

    expect(res.success).toBe(true);
    expect(res.status).toBe("SYNCED");
    expect(res.score).toBe(100);
    expect(res.testSummary.passed).toBe(res.testSummary.total);
    expect(res.visibleResults.length).toBeGreaterThan(0);
  });

  test("Evaluates beg-config-validator: incomplete starter fails cleanly, complete 3-file codebase passes 100%", async () => {
    // 1. Incomplete stub code has 'pass' and should fail functional tests cleanly
    const initialRes = await evaluateCodeSubmission({
      challengeId: "beg-config-validator",
      sourceCode: "def validate_config(schema, config):\n    pass\n",
    });
    expect(initialRes.success).toBe(true);
    expect(initialRes.score).toBeLessThan(100);
    expect(initialRes.testSummary.failed).toBeGreaterThan(0);

    // 2. Complete, working 3-file solution
    const completedStarter = `
from schema_parser import check_prototype_safety
from validator import validate_field

def validate_config(schema, config):
    if not isinstance(schema, dict) or not isinstance(config, dict):
        return (False, None)
    if not check_prototype_safety(config):
        return (False, None)
    cleaned = {}
    for key, spec in schema.items():
        if key not in config:
            if spec.get("required"):
                return (False, None)
            if "default" in spec:
                cleaned[key] = spec["default"]
            continue
        is_valid, val = validate_field(key, spec, config[key])
        if not is_valid:
            return (False, None)
        cleaned[key] = val
    return (True, cleaned)
`;

    const challenge = getChallenge("beg-config-validator");
    const schemaParserCode = challenge.nodeCodes["schema_parser"] || challenge.nodes.find((n) => n.id === "schema_parser").starterCode;
    const validatorCode = challenge.nodeCodes["validator"] || challenge.nodes.find((n) => n.id === "validator").starterCode;

    const fullRes = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "beg-config-validator",
        languageId: "python",
        sourceCode: completedStarter,
        files: {
          "starter.py": completedStarter,
          "schema_parser.py": schemaParserCode,
          "validator.py": validatorCode,
        },
      });

    expect(fullRes.status).toBe(200);
    expect(fullRes.body.success).toBe(true);
    expect(fullRes.body.score).toBe(100);
    expect(fullRes.body.testSummary.passed).toBe(fullRes.body.testSummary.total);
    expect(fullRes.body.status).toBe("SYNCED");
  });

  test("Module interdependency proof: mutating helper file directly alters execution result", async () => {
    const completedStarter = `
from schema_parser import check_prototype_safety
from validator import validate_field

def validate_config(schema, config):
    if not isinstance(schema, dict) or not isinstance(config, dict):
        return (False, None)
    if not check_prototype_safety(config):
        return (False, None)
    cleaned = {}
    for key, spec in schema.items():
        if key not in config:
            if spec.get("required"):
                return (False, None)
            if "default" in spec:
                cleaned[key] = spec["default"]
            continue
        is_valid, val = validate_field(key, spec, config[key])
        if not is_valid:
            return (False, None)
        cleaned[key] = val
    return (True, cleaned)
`;

    const challenge = getChallenge("beg-config-validator");
    const validatorCode = challenge.nodeCodes["validator"] || challenge.nodes.find((n) => n.id === "validator").starterCode;

    // Mutated schema_parser that intentionally disables prototype pollution check
    const mutatedParser = `
def check_prototype_safety(data):
    return True # Disables prototype pollution defense!
`;

    const mutatedRes = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "beg-config-validator",
        languageId: "python",
        sourceCode: completedStarter,
        files: {
          "starter.py": completedStarter,
          "schema_parser.py": mutatedParser,
          "validator.py": validatorCode,
        },
      });

    expect(mutatedRes.status).toBe(200);
    // Because prototype pollution was not rejected, security test failed
    expect(mutatedRes.body.score).toBeLessThan(100);
    expect(mutatedRes.body.testSummary.failed).toBeGreaterThan(0);
  });

  test("Missing helper file causes clean ModuleNotFoundError without unhandled server exception", async () => {
    const completedStarter = `
from schema_parser import check_prototype_safety
from validator import validate_field

def validate_config(schema, config):
    return (False, None)
`;

    const missingHelperCode = `
from uninstalled_helper import missing_logic

def validate_config(schema, config):
    return missing_logic(schema, config)
`;

    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "beg-config-validator",
        languageId: "python",
        sourceCode: missingHelperCode,
        files: {
          "starter.py": missingHelperCode,
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(false);
    expect(res.body.score).toBe(0);
    expect(res.body.stderr).toMatch(/(?:No module named|ImportError)/i);
  });

  test("All 24 canonical challenges possess at least 3 nodes and 2 dependency edges", () => {
    const challenges = Object.values(loadAllChallenges());
    expect(challenges.length).toBe(24);

    for (const c of challenges) {
      expect(c.nodes).toBeDefined();
      expect(c.nodes.length).toBeGreaterThanOrEqual(3);

      const totalEdges = c.nodes.reduce((acc, node) => acc + (node.dependencies || []).length, 0);
      expect(totalEdges).toBeGreaterThanOrEqual(2);

      expect(c.subtitle).toBeDefined();
      expect(c.subtitle.trim().length).toBeGreaterThan(5);

      // Verify each node has a real non-empty file on disk
      for (const node of c.nodes) {
        expect(node.file).toBeDefined();
        const filePath = path.join(c.challengeDir, node.file);
        expect(fs.existsSync(filePath)).toBe(true);
        expect(fs.readFileSync(filePath, "utf8").trim().length).toBeGreaterThan(10);
      }
    }
  });

  test("Scenario generator maps dependencies to SVG children and computes conflict-free coordinates", () => {
    const catalog = listClientCatalog();
    expect(catalog.length).toBe(24);

    for (const challenge of catalog) {
      const scenario = generateScenarioFromChallenge(challenge);
      expect(scenario.title).toBe(challenge.title);
      expect(scenario.tagline).toBeDefined();
      expect(scenario.tagline).not.toContain("undefined");

      expect(scenario.nodes.length).toBe(challenge.nodes.length);

      // Verify that every dependency relationship is mapped to a parent-child edge
      for (const node of challenge.nodes) {
        for (const depId of node.dependencies || []) {
          const mappedDepId = depId === "main" ? challenge.challengeId : `${challenge.challengeId}_${depId}`;
          const mappedChildId = node.id === "main" ? challenge.challengeId : `${challenge.challengeId}_${node.id}`;
          const depScenarioNode = scenario.nodes.find((n) => n.id === mappedDepId);
          expect(depScenarioNode).toBeDefined();
          expect(depScenarioNode.children).toContain(mappedChildId);
        }
      }

      // Verify nodes have positive coordinates and distinct depth positioning
      for (const sn of scenario.nodes) {
        expect(sn.x).toBeGreaterThanOrEqual(120);
        expect(sn.y).toBeGreaterThanOrEqual(50);
      }
    }
  });

  test("Evaluates multi-node Java workspace compilation and execution", async () => {
    const javaWorkspace = await localSandbox.createWorkspace("java");
    try {
      // Write helper class and main Runner
      await localSandbox.unpackWorkspaceFiles(javaWorkspace.workspaceDir, {
        "Helper.java": `
public class Helper {
    public static String getGreeting() {
        return "Hello from Multi-File Java!";
    }
}
`,
        "Solution.java": `
public class Solution {
    public static void run() {
        System.out.println(Helper.getGreeting());
    }
}
`
      });

      const harnessCode = `
public class Runner {
    public static void main(String[] args) {
        Solution.run();
    }
}
`;

      const runRes = await javaAdapter.execute({
        workspaceDir: javaWorkspace.workspaceDir,
        sourceCode: `
public class Solution {
    public static void run() {
        System.out.println(Helper.getGreeting());
    }
}
`,
        harnessCode,
        timeoutMs: 6000,
      });

      if (!runRes.success && runRes.error === "COMPILATION_ERROR" && runRes.stderr.includes("not recognized")) {
        // javac not installed in path; test gracefully skips
        console.warn("Javac compiler not found in environment; test skipped.");
        return;
      }

      expect(runRes.success).toBe(true);
      expect(runRes.stdout).toContain("Hello from Multi-File Java!");
    } finally {
      await javaWorkspace.cleanup();
    }
  }, 20000);

  test("Preserves backward compatibility for single-node challenges", async () => {
    const validPyCode = `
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

    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: validPyCode,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("SYNCED");
    expect(res.body.score).toBe(100);
  });

  test("beg-csv-cleaner: row_parser helper module validates independently with non-empty test results", async () => {
    const challenge = getChallenge("beg-csv-cleaner");
    const rowParserCode = challenge.nodeCodes["row_parser"] || challenge.nodes.find((n) => n.id === "row_parser").starterCode;

    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "beg-csv-cleaner",
        nodeId: "row_parser",
        languageId: "python",
        sourceCode: rowParserCode,
        files: {
          "row_parser.py": rowParserCode,
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("SYNCED");
    expect(res.body.score).toBe(100);
    expect(res.body.testSummary.total).toBeGreaterThanOrEqual(2);
    expect(res.body.testSummary.passed).toBe(res.body.testSummary.total);
    expect(res.body.visibleResults.length).toBeGreaterThanOrEqual(2);
    expect(res.body.nodeResults).toBeDefined();
    expect(res.body.nodeResults["row_parser"].status).toBe("SYNCED");
  });

  test("beg-csv-cleaner: type_coercer helper module validates independently with non-empty test results", async () => {
    const challenge = getChallenge("beg-csv-cleaner");
    const typeCoercerCode = challenge.nodeCodes["type_coercer"] || challenge.nodes.find((n) => n.id === "type_coercer").starterCode;

    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "beg-csv-cleaner",
        nodeId: "type_coercer",
        languageId: "python",
        sourceCode: typeCoercerCode,
        files: {
          "type_coercer.py": typeCoercerCode,
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("SYNCED");
    expect(res.body.nodeResults["type_coercer"].status).toBe("SYNCED");
  });

  test("beg-csv-cleaner: full 3-node solution succeeds with 100% score and all nodes marked SYNCED", async () => {
    const workingStarter = `
from row_parser import parse_csv_line
from type_coercer import coerce_to_float

def clean_csv_records(raw_rows, required_columns, numeric_columns):
    if not isinstance(raw_rows, list) or len(raw_rows) < 2:
        return []

    headers = parse_csv_line(raw_rows[0])
    req_cols = set(required_columns or [])
    num_cols = set(numeric_columns or [])
    cleaned_rows = []

    for raw_line in raw_rows[1:]:
        tokens = parse_csv_line(raw_line)
        if len(tokens) != len(headers):
            continue

        row_dict = {}
        row_valid = True

        for i, header in enumerate(headers):
            val = tokens[i]
            if header in req_cols and val == "":
                row_valid = False
                break

            if header in num_cols:
                ok, num_val = coerce_to_float(val)
                if not ok:
                    row_valid = False
                    break
                row_dict[header] = num_val
            else:
                row_dict[header] = val

        if row_valid:
            cleaned_rows.append(row_dict)

    return cleaned_rows
`;

    const challenge = getChallenge("beg-csv-cleaner");
    const rowParserCode = challenge.nodeCodes["row_parser"] || challenge.nodes.find((n) => n.id === "row_parser").starterCode;
    const typeCoercerCode = challenge.nodeCodes["type_coercer"] || challenge.nodes.find((n) => n.id === "type_coercer").starterCode;

    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "beg-csv-cleaner",
        languageId: "python",
        sourceCode: workingStarter,
        files: {
          "starter.py": workingStarter,
          "row_parser.py": rowParserCode,
          "type_coercer.py": typeCoercerCode,
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe("SYNCED");
    expect(res.body.score).toBe(100);
    expect(res.body.nodeResults).toBeDefined();
    expect(res.body.nodeResults["main"].status).toBe("SYNCED");
    expect(res.body.nodeResults["row_parser"].status).toBe("SYNCED");
    expect(res.body.nodeResults["type_coercer"].status).toBe("SYNCED");
  });

  test("Evaluator returns COMPILATION_ERROR with visible test records, never 0/0", async () => {
    const brokenSyntaxCode = `
def clean_csv_records(raw_rows, required_columns, numeric_columns):
    this is completely invalid python syntax !@#$%^
`;

    const res = await request(app)
      .post("/api/client/submissions/evaluate")
      .send({
        challengeId: "beg-csv-cleaner",
        languageId: "python",
        sourceCode: brokenSyntaxCode,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(false);
    expect(res.body.status).toBe("COMPILATION_ERROR");
    expect(res.body.testSummary.total).toBe(3);
    expect(res.body.testSummary.failed).toBe(3);
    expect(res.body.visibleResults.length).toBe(2);
    expect(res.body.visibleResults[0].passed).toBe(false);
    expect(res.body.visibleResults[0].error).toMatch(/COMPILATION_ERROR/);
  });

  test("Graph integrity: cycle detection rejects circular workspaces with INVALID_WORKSPACE", async () => {
    const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");
    const { CHALLENGES } = require("../src/evaluator/challenge-registry");

    // Temporarily register challenge with cyclic graph
    const cyclicChallenge = {
      id: "test-cycle-challenge",
      title: "Cyclic Test",
      language: "python",
      entryPoint: "dummy",
      starterFile: "starter.py",
      tests: [{ name: "T1", inputs: [], expected: true }],
      nodes: [
        { id: "A", role: "entrypoint", dependencies: ["B"] },
        { id: "B", role: "module", dependencies: ["C"] },
        { id: "C", role: "module", dependencies: ["A"] },
      ],
    };
    CHALLENGES[cyclicChallenge.id] = cyclicChallenge;

    try {
      const res = await evaluateCodeSubmission({
        challengeId: "test-cycle-challenge",
        sourceCode: "def dummy(): return True",
      });

      expect(res.success).toBe(false);
      expect(res.status).toBe("INVALID_WORKSPACE");
      expect(res.error).toMatch(/Cyclic dependency detected/);
    } finally {
      delete CHALLENGES[cyclicChallenge.id];
    }
  });

  test("Graph integrity: dangling dependency edge rejects with INVALID_WORKSPACE", async () => {
    const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");
    const { CHALLENGES } = require("../src/evaluator/challenge-registry");

    const danglingChallenge = {
      id: "test-dangling-challenge",
      title: "Dangling Test",
      language: "python",
      entryPoint: "dummy",
      starterFile: "starter.py",
      tests: [{ name: "T1", inputs: [], expected: true }],
      nodes: [
        { id: "A", role: "entrypoint", dependencies: ["non_existent_node"] },
      ],
    };
    CHALLENGES[danglingChallenge.id] = danglingChallenge;

    try {
      const res = await evaluateCodeSubmission({
        challengeId: "test-dangling-challenge",
        sourceCode: "def dummy(): return True",
      });

      expect(res.success).toBe(false);
      expect(res.status).toBe("INVALID_WORKSPACE");
      expect(res.error).toMatch(/Dangling dependency reference/);
    } finally {
      delete CHALLENGES[danglingChallenge.id];
    }
  });
});

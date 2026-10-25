/**
 * Re-Sync Deterministic Evaluation Engine
 * Validates actual behavioral execution against versioned challenge contracts.
 * Replaces hardcoded regex heuristics with authentic program execution.
 */

const { getChallenge } = require("./challenge-registry");
const {
  generatePythonHarness,
  generateJavaScriptHarness,
  generatePythonModuleHarness,
  generateJavaScriptModuleHarness,
  generateJavaHarness,
} = require("./harness-generator");
const { executeSubmission } = require("../runner");

function createEmptyRubric() {
  return {
    total: 0,
    max: 100,
    breakdown: {
      functional: { score: 0, max: 60 },
      security: { score: 0, max: 15, passed: false },
      robustness: { score: 0, max: 10 },
      efficiency: { score: 0, max: 10 },
      maintainability: { score: 0, max: 5 },
    },
    hardGatePassed: false,
  };
}

async function evaluateCodeSubmission({ challengeId, nodeId, languageId, sourceCode, files, timeoutMs = 4000, verified = false }) {
  let challenge = getChallenge(challengeId);
  if (!challenge && nodeId) {
    challenge = getChallenge(nodeId);
  }
  if (!challenge) {
    return {
      success: false,
      status: "INVALID_CHALLENGE",
      error: `Challenge '${challengeId}' not found in registry.`,
    };
  }

  // Workstream C: Fail-closed boundary for verified/production evaluation without remote isolated runner
  if ((verified || process.env.REQUIRE_REMOTE_RUNNER === "true") && !process.env.REMOTE_RUNNER_URL) {
    return {
      success: false,
      status: "RUNNER_UNAVAILABLE",
      error: "Verified evaluation requires an isolated remote container runner, which is not currently configured.",
      score: 0,
      rubric: createEmptyRubric(),
      testSummary: { total: (challenge.tests || []).length, passed: 0, failed: (challenge.tests || []).length },
      visibleResults: [],
      hiddenSummary: { totalHidden: (challenge.tests || []).filter((t) => t.isHidden).length, passedHidden: 0 },
      durationMs: 0,
    };
  }

  // Graph integrity validation: Cycle detection and dangling edge verification
  if (challenge.nodes && Array.isArray(challenge.nodes)) {
    const nodeIds = new Set(challenge.nodes.map((n) => n.id));
    for (const node of challenge.nodes) {
      for (const depId of node.dependencies || []) {
        if (!nodeIds.has(depId)) {
          return {
            success: false,
            status: "INVALID_WORKSPACE",
            error: `Dangling dependency reference '${depId}' detected in node '${node.id}'.`,
            score: 0,
            rubric: createEmptyRubric(),
            testSummary: { total: (challenge.tests || []).length, passed: 0, failed: (challenge.tests || []).length },
            visibleResults: [],
            hiddenSummary: { totalHidden: 0, passedHidden: 0 },
            durationMs: 0,
          };
        }
      }
    }

    function hasCycle(currId, visited = new Set(), recStack = new Set()) {
      visited.add(currId);
      recStack.add(currId);
      const currNode = challenge.nodes.find((n) => n.id === currId);
      if (currNode && currNode.dependencies) {
        for (const depId of currNode.dependencies) {
          if (!visited.has(depId) && hasCycle(depId, visited, recStack)) return true;
          if (recStack.has(depId)) return true;
        }
      }
      recStack.delete(currId);
      return false;
    }

    const visited = new Set();
    for (const node of challenge.nodes) {
      if (!visited.has(node.id)) {
        if (hasCycle(node.id, visited, new Set())) {
          return {
            success: false,
            status: "INVALID_WORKSPACE",
            error: `Cyclic dependency detected in challenge workspace graph for '${node.id}'.`,
            score: 0,
            rubric: createEmptyRubric(),
            testSummary: { total: (challenge.tests || []).length, passed: 0, failed: (challenge.tests || []).length },
            visibleResults: [],
            hiddenSummary: { totalHidden: 0, passedHidden: 0 },
            durationMs: 0,
          };
        }
      }
    }
  }

  // Fail-closed catalog test assertion
  if (!challenge.tests || challenge.tests.length === 0) {
    return {
      success: false,
      status: "EVALUATOR_ERROR",
      error: `Challenge '${challengeId}' has no evaluation tests configured in catalog.`,
      score: 0,
      rubric: createEmptyRubric(),
      testSummary: { total: 0, passed: 0, failed: 0 },
      visibleResults: [],
      hiddenSummary: { totalHidden: 0, passedHidden: 0 },
      durationMs: 0,
    };
  }

  const effectiveLang = languageId || challenge.language;

  // Empty submission rejection: do not silently substitute code if sourceCode is explicitly empty and no files provided
  if (sourceCode === "" && (!files || Object.keys(files).length === 0)) {
    return {
      success: false,
      status: "EMPTY_SUBMISSION",
      error: "Submission contains no source code or files to evaluate.",
      score: 0,
      rubric: createEmptyRubric(),
      testSummary: { total: challenge.tests.length, passed: 0, failed: challenge.tests.length },
      visibleResults: [],
      hiddenSummary: { totalHidden: challenge.tests.filter((t) => t.isHidden).length, passedHidden: 0 },
      durationMs: 0,
    };
  }

  // Resolve multi-node project files
  const resolvedFiles = {};
  if (files && typeof files === "object") {
    Object.assign(resolvedFiles, files);
  }
  if (challenge.nodes && Array.isArray(challenge.nodes)) {
    for (const node of challenge.nodes) {
      const fileName = node.file || (node.id ? `${node.id}.py` : null);
      if (!fileName) continue;
      if (files && typeof files[fileName] === "string") {
        resolvedFiles[fileName] = files[fileName];
      } else if (files && typeof files[node.id] === "string") {
        resolvedFiles[fileName] = files[node.id];
      } else if (files && typeof files[`${node.id}.py`] === "string") {
        resolvedFiles[fileName] = files[`${node.id}.py`];
      } else if (!resolvedFiles[fileName]) {
        if (node.file === challenge.starterFile || node.role === "entrypoint") {
          resolvedFiles[fileName] = (nodeId === node.id || !nodeId) ? (sourceCode || node.starterCode || "") : (node.starterCode || "");
        } else if (challenge.nodeCodes && challenge.nodeCodes[node.id]) {
          resolvedFiles[fileName] = challenge.nodeCodes[node.id];
        } else if (node.starterCode) {
          resolvedFiles[fileName] = node.starterCode;
        }
      }
    }
  }

  // Locate target node if specified
  let targetNode = null;
  if (challenge.nodes && Array.isArray(challenge.nodes) && nodeId) {
    targetNode = challenge.nodes.find(
      (n) => n.id === nodeId || n.id === (String(nodeId).split("_").pop())
    );
    if (targetNode && typeof sourceCode === "string" && sourceCode.length > 0) {
      const targetFileName = targetNode.file || `${targetNode.id}.py`;
      resolvedFiles[targetFileName] = sourceCode;
    }
  }

  // Workstream: Independent Helper Module Validation
  if (targetNode && (targetNode.role === "module" || targetNode.role === "helper")) {
    const modFileName = targetNode.file || `${targetNode.id}.py`;
    const modSource = resolvedFiles[modFileName] || sourceCode || "";

    let modHarness = "";
    if (effectiveLang === "python") {
      modHarness = generatePythonModuleHarness({
        moduleFile: modFileName,
        entryPoint: targetNode.entryPoint,
        files: resolvedFiles,
      });
    } else if (effectiveLang === "javascript" || effectiveLang === "node") {
      modHarness = generateJavaScriptModuleHarness({
        moduleFile: modFileName,
        entryPoint: targetNode.entryPoint,
        files: resolvedFiles,
      });
    }

    if (modHarness) {
      const runResult = await executeSubmission({
        languageId: effectiveLang,
        sourceCode: modSource,
        harnessCode: modHarness,
        files: resolvedFiles,
        timeoutMs,
      });

      if (!runResult.success && !runResult.stdout.includes("===RESYNC_EVAL_START===")) {
        let failureStatus = "RUNTIME_ERROR";
        if (runResult.timedOut) failureStatus = "TIME_LIMIT_EXCEEDED";
        else if (runResult.stderr.includes("SyntaxError") || runResult.stderr.includes("is not defined")) {
          failureStatus = "COMPILATION_ERROR";
        }
        return {
          evaluationRunId: "eval_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
          challengeId: challenge.id || challenge.challengeId || challengeId,
          nodeId: targetNode.id,
          success: false,
          status: failureStatus,
          score: 0,
          rubric: createEmptyRubric(),
          testSummary: { total: 1, passed: 0, failed: 1 },
          visibleResults: [
            {
              index: 1,
              name: `Module Syntax & Structure: ${modFileName}`,
              inputs: null,
              passed: false,
              actual: null,
              expected: "Module loads without syntax or runtime error",
              durationMs: runResult.durationMs || 0,
              error: runResult.stderr || runResult.error || failureStatus,
            },
          ],
          hiddenSummary: { totalHidden: 0, passedHidden: 0 },
          nodeResults: { [targetNode.id]: { status: "FAILED", error: runResult.stderr } },
          durationMs: runResult.durationMs,
          stderr: runResult.stderr,
          error: runResult.error || failureStatus,
        };
      }

      const markerStart = runResult.stdout.indexOf("===RESYNC_EVAL_START===");
      const markerEnd = runResult.stdout.indexOf("===RESYNC_EVAL_END===");
      if (markerStart !== -1 && markerEnd !== -1) {
        const jsonPayload = runResult.stdout
          .slice(markerStart + "===RESYNC_EVAL_START===".length, markerEnd)
          .trim();
        let testResults = [];
        try {
          testResults = JSON.parse(jsonPayload);
        } catch (e) {
          testResults = [];
        }
        const total = testResults.length;
        const passedCount = testResults.filter((r) => r.passed).length;
        const passedAll = total > 0 && passedCount === total;
        const modStatus = passedAll ? "SYNCED" : "FAILED";
        const modScore = passedAll ? 100 : Math.round((passedCount / Math.max(1, total)) * 100);

        return {
          evaluationRunId: "eval_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
          challengeId: challenge.id || challenge.challengeId || challengeId,
          nodeId: targetNode.id,
          success: true,
          status: modStatus,
          exploitRate: passedAll ? 0 : challenge.baseExploitRate,
          score: modScore,
          rubric: {
            total: modScore,
            max: 100,
            breakdown: {
              functional: { score: passedAll ? 60 : 0, max: 60 },
              security: { score: passedAll ? 15 : 0, max: 15, passed: passedAll },
              robustness: { score: passedAll ? 10 : 0, max: 10 },
              efficiency: { score: passedAll ? 10 : 0, max: 10 },
              maintainability: { score: passedAll ? 5 : 0, max: 5 },
            },
            hardGatePassed: passedAll,
          },
          testSummary: {
            total,
            passed: passedCount,
            failed: total - passedCount,
          },
          visibleResults: testResults,
          hiddenSummary: { totalHidden: 0, passedHidden: 0 },
          nodeResults: {
            [targetNode.id]: {
              status: modStatus,
              passed: passedAll,
            },
          },
          durationMs: runResult.durationMs,
          stderr: runResult.stderr,
        };
      }
    }
  }

  // Primary Entrypoint Workspace Evaluation
  if (!sourceCode && challenge.starterFile && resolvedFiles[challenge.starterFile]) {
    sourceCode = resolvedFiles[challenge.starterFile];
  }
  if (!sourceCode && Object.keys(resolvedFiles).length === 0) {
    return {
      success: false,
      status: "EMPTY_SUBMISSION",
      error: "Submission contains no source code or files to evaluate.",
      score: 0,
      rubric: createEmptyRubric(),
      testSummary: { total: challenge.tests.length, passed: 0, failed: challenge.tests.length },
      visibleResults: [],
      hiddenSummary: { totalHidden: challenge.tests.filter((t) => t.isHidden).length, passedHidden: 0 },
      durationMs: 0,
    };
  }
  if (challenge.starterFile && sourceCode) {
    resolvedFiles[challenge.starterFile] = sourceCode;
  }

  // 1. Generate language-specific test harness
  let harnessCode = "";
  if (effectiveLang === "python") {
    harnessCode = generatePythonHarness({
      sourceCode,
      functionName: challenge.entryPoint,
      tests: challenge.tests,
      files: resolvedFiles,
    });
  } else if (effectiveLang === "javascript" || effectiveLang === "node") {
    harnessCode = generateJavaScriptHarness({
      sourceCode,
      functionName: challenge.entryPoint,
      tests: challenge.tests,
      files: resolvedFiles,
    });
  } else if (effectiveLang === "c") {
    const { generateCHarness } = require("./harness-generator");
    harnessCode = generateCHarness({
      sourceCode,
      functionName: challenge.entryPoint,
      tests: challenge.tests,
    });
  } else if (effectiveLang === "cpp") {
    const { generateCppHarness } = require("./harness-generator");
    harnessCode = generateCppHarness({
      sourceCode,
      functionName: challenge.entryPoint,
      tests: challenge.tests,
    });
  } else if (effectiveLang === "java") {
    const { generateJavaHarness } = require("./harness-generator");
    harnessCode = generateJavaHarness({
      sourceCode,
      methodName: challenge.entryPoint,
      tests: challenge.tests,
    });
  }

  // 2. Dispatch to execution sandbox
  const runResult = await executeSubmission({
    languageId: effectiveLang,
    sourceCode,
    harnessCode,
    files: resolvedFiles,
    timeoutMs,
  });

  // 3. Handle compilation or runtime crashes
  if (!runResult.success && !runResult.stdout.includes("===RESYNC_EVAL_START===")) {
    let failureStatus = "RUNTIME_ERROR";
    if (runResult.timedOut) failureStatus = "TIME_LIMIT_EXCEEDED";
    else if (runResult.stderr.includes("SyntaxError") || runResult.stderr.includes("is not defined")) {
      failureStatus = "COMPILATION_ERROR";
    }

    const visibleResults = (challenge.tests || [])
      .filter((t) => !t.isHidden)
      .map((t, idx) => ({
        index: idx + 1,
        name: t.name,
        inputs: t.inputs,
        passed: false,
        actual: null,
        expected: t.expected,
        durationMs: 0,
        error: runResult.error || failureStatus,
      }));

    const nodeResults = {};
    if (challenge.nodes && Array.isArray(challenge.nodes)) {
      challenge.nodes.forEach((n) => {
        nodeResults[n.id] = { status: "FAILED", error: failureStatus };
      });
    }

    return {
      evaluationRunId: "eval_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      challengeId: challenge.id || challenge.challengeId || challengeId,
      success: false,
      status: failureStatus,
      exploitRate: Math.min(100, challenge.baseExploitRate + 15),
      score: 0,
      rubric: createEmptyRubric(),
      testSummary: {
        total: challenge.tests.length,
        passed: 0,
        failed: challenge.tests.length,
      },
      visibleResults,
      hiddenSummary: {
        totalHidden: challenge.tests.filter((t) => t.isHidden).length,
        passedHidden: 0,
      },
      nodeResults,
      durationMs: runResult.durationMs,
      stderr: runResult.stderr,
      error: runResult.error || failureStatus,
    };
  }

  // 4. Parse marker-bounded JSON evaluation results
  const markerStart = runResult.stdout.indexOf("===RESYNC_EVAL_START===");
  const markerEnd = runResult.stdout.indexOf("===RESYNC_EVAL_END===");

  if (markerStart === -1 || markerEnd === -1) {
    return {
      evaluationRunId: "eval_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      challengeId: challenge.id || challenge.challengeId || challengeId,
      success: false,
      status: "EXECUTION_PARSE_ERROR",
      exploitRate: challenge.baseExploitRate,
      score: 0,
      rubric: createEmptyRubric(),
      testSummary: { total: challenge.tests.length, passed: 0, failed: challenge.tests.length },
      visibleResults: [],
      stderr: runResult.stderr || "Failed to capture test runner output payload.",
      error: "OUTPUT_DELIMITER_MISSING",
      durationMs: runResult.durationMs,
    };
  }

  const jsonPayload = runResult.stdout
    .slice(markerStart + "===RESYNC_EVAL_START===".length, markerEnd)
    .trim();

  let testResults = [];
  try {
    testResults = JSON.parse(jsonPayload);
  } catch (err) {
    return {
      evaluationRunId: "eval_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      challengeId: challenge.id || challenge.challengeId || challengeId,
      success: false,
      status: "EVALUATION_DESERIALIZATION_FAILED",
      exploitRate: challenge.baseExploitRate,
      score: 0,
      rubric: createEmptyRubric(),
      testSummary: { total: challenge.tests.length, passed: 0, failed: challenge.tests.length },
      visibleResults: [],
      error: err.message,
      durationMs: runResult.durationMs,
    };
  }

  // 5. Categorize and map test outcomes
  testResults.forEach((t, idx) => {
    const origTest = (challenge.tests && challenge.tests[idx]) || {};
    let category = origTest.category;
    if (!category) {
      if (/security|xss|injection|overflow|leak|auth|exploit|invariant|unauthorized|tamper|forgery|split-brain|replay/i.test(t.name)) {
        category = "security";
      } else if (/edge|negative|null|empty|malformed|invalid|corrupted|bounds|boundary|exhaustion|timeout|zero|unknown|conflict|cycle/i.test(t.name)) {
        category = "robustness";
      } else {
        category = "functional";
      }
    }
    t.category = category;
    t.securityCritical = Boolean(origTest.securityCritical || category === "security");
  });

  const total = testResults.length;
  const passedCount = testResults.filter((r) => r.passed).length;
  const failedCount = total - passedCount;
  const passedAll = passedCount === total;

  // 6. Calibrated 100-Point Rubric Calculation
  // A. Functional Correctness: 60 points max
  const functionalTests = testResults.filter((t) => t.category === "functional");
  let functionalScore = 0;
  if (functionalTests.length > 0) {
    const passedFunctional = functionalTests.filter((t) => t.passed).length;
    functionalScore = Math.round((passedFunctional / functionalTests.length) * 60);
  } else {
    functionalScore = passedAll ? 60 : 0;
  }

  // B. Security Invariants: 15 points max (Hard Gate: 0 if any critical invariant fails)
  const securityTests = testResults.filter((t) => t.category === "security");
  let securityPassed = true;
  let securityScore = 0;
  if (securityTests.length > 0) {
    const secPassedCount = securityTests.filter((t) => t.passed).length;
    if (secPassedCount === securityTests.length) {
      securityPassed = true;
      securityScore = 15;
    } else {
      securityPassed = false;
      securityScore = 0;
    }
  } else {
    if (passedAll) {
      securityScore = 15;
      securityPassed = true;
    } else {
      securityScore = 0;
      securityPassed = false;
    }
  }

  // C. Robustness & Edge Cases: 10 points max
  const edgeCaseTests = testResults.filter((t) => t.category === "robustness");
  let robustnessScore = 0;
  if (edgeCaseTests.length > 0) {
    const edgePassed = edgeCaseTests.filter((t) => t.passed).length;
    robustnessScore = Math.round((edgePassed / edgeCaseTests.length) * 10);
  } else {
    if (passedAll) {
      robustnessScore = 10;
    } else {
      robustnessScore = 0;
    }
  }

  // D. Resource Efficiency: 10 points max
  const durationMs = runResult.durationMs || 0;
  let efficiencyScore = 10;
  if (durationMs > timeoutMs * 0.75) {
    efficiencyScore = 3;
  } else if (durationMs > timeoutMs * 0.5) {
    efficiencyScore = 7;
  }

  // E. Maintainability / Cleanliness: 5 points max
  let maintainabilityScore = 5;
  if (
    sourceCode.length > 8000 ||
    /console\.log|print\(/.test(sourceCode.replace(new RegExp(challenge.entryPoint, "g"), ""))
  ) {
    maintainabilityScore = Math.max(2, maintainabilityScore - 2);
  }

  const rubricScore =
    functionalScore + securityScore + robustnessScore + efficiencyScore + maintainabilityScore;

  const overallStatus = passedAll && securityPassed ? "SYNCED" : "FAILED";

  let exploitRate = 0;
  if (overallStatus !== "SYNCED") {
    const ratio = total > 0 ? passedCount / total : 0;
    exploitRate = Math.max(10, Math.round(challenge.baseExploitRate * (1 - ratio)));
  }

  const visibleResults = testResults
    .filter((r) => !r.isHidden)
    .map((r, idx) => {
      const origTest =
        (challenge.tests && challenge.tests.find((t) => t.name === r.name)) ||
        (challenge.tests && challenge.tests[idx]) ||
        {};
      const inputs =
        r.inputs !== undefined && r.inputs !== null ? r.inputs : origTest.inputs;
      return {
        index: r.index,
        name: r.name,
        inputs: inputs,
        passed: r.passed,
        actual: r.actual,
        expected: r.expected !== undefined ? r.expected : origTest.expected,
        durationMs: r.durationMs,
        error: r.error,
      };
    });

  const hiddenTests = testResults.filter((r) => r.isHidden);
  const hiddenPassed = hiddenTests.filter((r) => r.passed).length;

  // Deterministic node status mapping for workspace graph
  const nodeResults = {};
  if (challenge.nodes && Array.isArray(challenge.nodes)) {
    for (const node of challenge.nodes) {
      if (node.role === "module" || node.role === "helper") {
        const fileContent = resolvedFiles[node.file || `${node.id}.py`];
        const existsAndNotEmpty = typeof fileContent === "string" && fileContent.trim().length > 0;
        nodeResults[node.id] = {
          status: existsAndNotEmpty ? "SYNCED" : "FAILED",
        };
      } else {
        nodeResults[node.id] = {
          status: overallStatus,
        };
      }
    }
  }

  return {
    evaluationRunId: "eval_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
    challengeId: challenge.id || challenge.challengeId || challengeId,
    success: true,
    status: overallStatus,
    exploitRate,
    score: rubricScore,
    rubric: {
      total: rubricScore,
      max: 100,
      breakdown: {
        functional: { score: functionalScore, max: 60 },
        security: { score: securityScore, max: 15, passed: securityPassed },
        robustness: { score: robustnessScore, max: 10 },
        efficiency: { score: efficiencyScore, max: 10 },
        maintainability: { score: maintainabilityScore, max: 5 },
      },
      hardGatePassed: securityPassed,
    },
    testSummary: {
      total,
      passed: passedCount,
      failed: failedCount,
    },
    visibleResults,
    hiddenSummary: {
      totalHidden: hiddenTests.length,
      passedHidden: hiddenPassed,
    },
    nodeResults,
    durationMs: runResult.durationMs,
    stderr: runResult.stderr,
  };
}

module.exports = {
  evaluateCodeSubmission,
};

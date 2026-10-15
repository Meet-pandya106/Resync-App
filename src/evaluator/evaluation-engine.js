/**
 * Re-Sync Deterministic Evaluation Engine
 * Validates actual behavioral execution against versioned challenge contracts.
 * Replaces hardcoded regex heuristics with authentic program execution.
 */

const { getChallenge } = require("./challenge-registry");
const {
  generatePythonHarness,
  generateJavaScriptHarness,
  generateJavaHarness,
} = require("./harness-generator");
const { executeSubmission } = require("../runner");

async function evaluateCodeSubmission({ challengeId, languageId, sourceCode, timeoutMs = 4000 }) {
  const challenge = getChallenge(challengeId);
  if (!challenge) {
    return {
      success: false,
      status: "INVALID_CHALLENGE",
      error: `Challenge '${challengeId}' not found in registry.`,
    };
  }

  const effectiveLang = languageId || challenge.language;

  // 1. Generate language-specific test harness
  let harnessCode = "";
  if (effectiveLang === "python") {
    harnessCode = generatePythonHarness({
      sourceCode,
      functionName: challenge.entryPoint,
      tests: challenge.tests,
    });
  } else if (effectiveLang === "javascript" || effectiveLang === "node") {
    harnessCode = generateJavaScriptHarness({
      sourceCode,
      functionName: challenge.entryPoint,
      tests: challenge.tests,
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
    timeoutMs,
  });

  // 3. Handle compilation or runtime crashes
  if (!runResult.success && !runResult.stdout.includes("===RESYNC_EVAL_START===")) {
    let failureStatus = "RUNTIME_ERROR";
    if (runResult.timedOut) failureStatus = "TIME_LIMIT_EXCEEDED";
    else if (runResult.stderr.includes("SyntaxError") || runResult.stderr.includes("is not defined")) {
      failureStatus = "COMPILATION_ERROR";
    }

    return {
      success: false,
      status: failureStatus,
      exploitRate: Math.min(100, challenge.baseExploitRate + 15),
      testSummary: {
        total: challenge.tests.length,
        passed: 0,
        failed: challenge.tests.length,
      },
      visibleResults: [],
      hiddenSummary: {
        totalHidden: challenge.tests.filter((t) => t.isHidden).length,
        passedHidden: 0,
      },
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
      success: false,
      status: "EXECUTION_PARSE_ERROR",
      exploitRate: challenge.baseExploitRate,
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
      success: false,
      status: "EVALUATION_DESERIALIZATION_FAILED",
      exploitRate: challenge.baseExploitRate,
      error: err.message,
      durationMs: runResult.durationMs,
    };
  }

  // 5. Aggregate outcomes
  const total = testResults.length;
  const passedCount = testResults.filter((r) => r.passed).length;
  const failedCount = total - passedCount;
  const passedAll = passedCount === total;

  // Mathematical exploit rate reduction:
  // If 100% passed -> 0%
  // Else baseExploitRate * (1 - passed / total)
  let exploitRate = 0;
  if (!passedAll) {
    const ratio = total > 0 ? passedCount / total : 0;
    exploitRate = Math.max(10, Math.round(challenge.baseExploitRate * (1 - ratio)));
  }

  const visibleResults = testResults
    .filter((r) => !r.isHidden)
    .map((r) => ({
      index: r.index,
      name: r.name,
      passed: r.passed,
      actual: r.actual,
      expected: r.expected,
      durationMs: r.durationMs,
      error: r.error,
    }));

  const hiddenTests = testResults.filter((r) => r.isHidden);
  const hiddenPassed = hiddenTests.filter((r) => r.passed).length;

  return {
    success: true,
    status: passedAll ? "SYNCED" : "FAILED",
    exploitRate,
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
    durationMs: runResult.durationMs,
    stderr: runResult.stderr,
  };
}

module.exports = {
  evaluateCodeSubmission,
};

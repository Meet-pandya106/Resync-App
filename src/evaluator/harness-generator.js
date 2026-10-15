/**
 * Re-Sync Multi-Language Test Harness Generator
 * Generates runtime test wrapper scripts that invoke user code against
 * structured test vectors and emit standardized JSON test results to stdout.
 */

function generatePythonHarness({ sourceCode, functionName, tests }) {
  const testsJson = JSON.stringify(tests);
  return `
import sys
import json
import time

# Injected user solution
${sourceCode}

TEST_SUITE = json.loads(${JSON.stringify(testsJson)})

def normalize(val):
    if isinstance(val, tuple):
        return [normalize(x) for x in val]
    if isinstance(val, list):
        return [normalize(x) for x in val]
    if isinstance(val, dict):
        return {k: normalize(v) for k, v in val.items()}
    return val

def run_suite():
    results = []
    target_fn = globals().get("${functionName}")
    if not target_fn:
        sys.stderr.write("Function '${functionName}' is not defined in submission.\\n")
        sys.exit(2)

    for idx, test in enumerate(TEST_SUITE):
        name = test.get("name", f"Test #{idx + 1}")
        inputs = test.get("inputs", [])
        expected = test.get("expected")
        is_hidden = test.get("isHidden", False)
        
        t0 = time.perf_counter()
        passed = False
        actual = None
        error_msg = None
        
        try:
            actual = target_fn(*inputs)
            passed = (normalize(actual) == normalize(expected))
        except Exception as e:
            error_msg = str(e)
            passed = False
        
        duration_ms = round((time.perf_counter() - t0) * 1000, 2)
        
        results.append({
            "index": idx + 1,
            "name": name,
            "passed": bool(passed),
            "actual": None if is_hidden else actual,
            "expected": None if is_hidden else expected,
            "durationMs": duration_ms,
            "isHidden": is_hidden,
            "error": error_msg
        })

    print("===RESYNC_EVAL_START===")
    print(json.dumps(results))
    print("===RESYNC_EVAL_END===")

if __name__ == "__main__":
    run_suite()
`;
}

function generateJavaScriptHarness({ sourceCode, functionName, tests }) {
  const testsJson = JSON.stringify(tests);
  return `
const { performance } = require('perf_hooks');

// Injected user solution
${sourceCode}

const TEST_SUITE = ${testsJson};

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function runSuite() {
  const targetFn = (typeof ${functionName} === 'function') ? ${functionName} : (module.exports && module.exports.${functionName});
  if (typeof targetFn !== 'function') {
    process.stderr.write("Function '${functionName}' is not defined in submission.\\n");
    process.exit(2);
  }

  const results = [];
  for (let idx = 0; idx < TEST_SUITE.length; idx++) {
    const test = TEST_SUITE[idx];
    const name = test.name || \`Test #\${idx + 1}\`;
    const inputs = test.inputs || [];
    const expected = test.expected;
    const isHidden = Boolean(test.isHidden);

    const t0 = performance.now();
    let passed = false;
    let actual = null;
    let errorMsg = null;

    try {
      actual = targetFn.apply(null, inputs);
      passed = deepEqual(actual, expected);
    } catch (err) {
      errorMsg = err.message || String(err);
      passed = false;
    }

    const durationMs = Number((performance.now() - t0).toFixed(2));
    results.push({
      index: idx + 1,
      name,
      passed,
      actual: isHidden ? null : actual,
      expected: isHidden ? null : expected,
      durationMs,
      isHidden,
      error: errorMsg,
    });
  }

  console.log("===RESYNC_EVAL_START===");
  console.log(JSON.stringify(results));
  console.log("===RESYNC_EVAL_END===");
}

runSuite();
`;
}

function generateCHarness({ sourceCode, functionName, tests }) {
  const testCalls = tests.map((t, idx) => {
    const isHidden = Boolean(t.isHidden);
    const args = (t.inputs || []).map(arg => typeof arg === 'string' ? `"${arg.replace(/"/g, '\\"')}"` : arg).join(', ');
    const expected = typeof t.expected === 'string' ? `"${t.expected.replace(/"/g, '\\"')}"` : t.expected;
    return `
    {
        int actual = ${functionName}(${args});
        int expected = ${expected};
        bool passed = (actual == expected);
        if (${idx} > 0) printf(",");
        if (${isHidden}) {
            printf("{\\"index\\":%d,\\"name\\":\\"${t.name.replace(/"/g, '\\"')}\\",\\"passed\\":%s,\\"durationMs\\":1,\\"isHidden\\":true}",
                   ${idx + 1}, passed ? "true" : "false");
        } else {
            printf("{\\"index\\":%d,\\"name\\":\\"${t.name.replace(/"/g, '\\"')}\\",\\"passed\\":%s,\\"actual\\":%d,\\"expected\\":%d,\\"durationMs\\":1,\\"isHidden\\":false}",
                   ${idx + 1}, passed ? "true" : "false", actual, expected);
        }
    }`;
  }).join("\n");

  return `
#include <stdio.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

// User submission
${sourceCode}

int main() {
    printf("===RESYNC_EVAL_START===\\n[");
    ${testCalls}
    printf("]\\n===RESYNC_EVAL_END===\\n");
    return 0;
}
`;
}

function generateCppHarness({ sourceCode, functionName, tests }) {
  const testCalls = tests.map((t, idx) => {
    const isHidden = Boolean(t.isHidden);
    const args = (t.inputs || []).map(arg => typeof arg === 'string' ? `std::string("${arg.replace(/"/g, '\\"')}")` : arg).join(', ');
    const expected = t.expected;
    return `
    {
        bool actual = ${functionName}(${args});
        bool expected = ${expected};
        bool passed = (actual == expected);
        if (${idx} > 0) std::cout << ",";
        std::cout << "{\\"index\\":" << ${idx + 1} << ",\\"name\\":\\"${t.name.replace(/"/g, '\\"')}\\",\\"passed\\":" << (passed ? "true" : "false") << ",\\"durationMs\\":1,\\"isHidden\\":" << (${isHidden ? "true" : "false"}) << "}";
    }`;
  }).join("\n");

  return `
#include <iostream>
#include <string>
#include <vector>

// User submission
${sourceCode}

int main() {
    std::cout << "===RESYNC_EVAL_START===\\n[";
    ${testCalls}
    std::cout << "]\\n===RESYNC_EVAL_END===\\n";
    return 0;
}
`;
}

function generateJavaHarness({ sourceCode, methodName = "validatePacket", tests }) {
  const testCalls = tests.map((t, idx) => {
    const isHidden = Boolean(t.isHidden);
    const args = (t.inputs || []).map(arg => typeof arg === 'string' ? `"${arg.replace(/"/g, '\\"')}"` : arg).join(', ');
    const expected = t.expected;
    return `
        {
            boolean actual = Solution.${methodName}(${args});
            boolean expected = ${expected};
            boolean passed = (actual == expected);
            if (${idx} > 0) System.out.print(",");
            System.out.print("{\\"index\\":" + ${idx + 1} + ",\\"name\\":\\"${t.name.replace(/"/g, '\\"')}\\",\\"passed\\":" + passed + ",\\"durationMs\\":1,\\"isHidden\\":" + ${isHidden} + "}");
        }
    `;
  }).join("\n");

  // In Java adapter, Solution.java is saved separately! Runner.java only references Solution!
  return `
public class Runner {
    public static void main(String[] args) {
        System.out.println("===RESYNC_EVAL_START===");
        System.out.print("[");
        ${testCalls}
        System.out.println("]");
        System.out.println("===RESYNC_EVAL_END===");
    }
}
`;
}

module.exports = {
  generatePythonHarness,
  generateJavaScriptHarness,
  generateCHarness,
  generateCppHarness,
  generateJavaHarness,
};

/**
 * Re-Sync Multi-Language Test Harness Generator
 * Generates runtime test wrapper scripts that invoke user code against
 * structured test vectors and emit standardized JSON test results to stdout.
 */

function generatePythonHarness({ sourceCode, functionName, tests, files = {} }) {
  const testsJson = JSON.stringify(tests);
  const filesJson = JSON.stringify(files || {});
  return `
import sys
import json
import time
import os

# Multi-node workspace setup: unpack dependent source modules
PROJECT_FILES = json.loads(${JSON.stringify(filesJson)})
for rel_path, file_content in PROJECT_FILES.items():
    clean_path = os.path.normpath(rel_path)
    if not os.path.isabs(clean_path) and not clean_path.startswith("..") and clean_path != "harness.py":
        dir_name = os.path.dirname(clean_path)
        if dir_name:
            os.makedirs(dir_name, exist_ok=True)
        with open(clean_path, "w", encoding="utf-8") as _f:
            _f.write(file_content)

if "" not in sys.path:
    sys.path.insert(0, "")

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
    missing_fn_err = None
    if not target_fn:
        missing_fn_err = f"Function '${functionName}' is not defined in submission."

    for idx, test in enumerate(TEST_SUITE):
        name = test.get("name", f"Test #{idx + 1}")
        inputs = test.get("inputs", [])
        expected = test.get("expected")
        is_hidden = test.get("isHidden", False)
        
        if missing_fn_err:
            results.append({
                "index": idx + 1,
                "name": name,
                "passed": False,
                "inputs": None if is_hidden else inputs,
                "actual": None,
                "expected": None if is_hidden else expected,
                "durationMs": 0,
                "isHidden": is_hidden,
                "error": missing_fn_err
            })
            continue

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
            "inputs": None if is_hidden else inputs,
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

function normalizeOutput(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return val.toISOString();
  if (val instanceof Set) return Array.from(val);
  if (val instanceof Map) {
    const obj = {};
    for (const [k, v] of val.entries()) {
      obj[String(k)] = v;
    }
    return obj;
  }
  return val;
}

function safeJsonSanitize(val, seen = new WeakSet()) {
  if (val === null || typeof val !== 'object') return val;
  if (seen.has(val)) return '[Circular Reference]';
  seen.add(val);
  if (Array.isArray(val)) {
    return val.map(x => safeJsonSanitize(x, seen));
  }
  const res = {};
  for (const k of Object.keys(val)) {
    res[k] = safeJsonSanitize(val[k], seen);
  }
  return res;
}

function semanticDeepEqual(rawA, rawB, stackA = [], stackB = []) {
  const a = normalizeOutput(rawA);
  const b = normalizeOutput(rawB);

  if (Object.is(a, b)) return true;

  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
    return false;
  }

  // Active stack cycle detection
  const idxA = stackA.indexOf(a);
  if (idxA !== -1) {
    return stackB[idxA] === b;
  }

  stackA.push(a);
  stackB.push(b);

  try {
    const aIsArr = Array.isArray(a);
    const bIsArr = Array.isArray(b);
    if (aIsArr || bIsArr) {
      if (!aIsArr || !bIsArr || a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!semanticDeepEqual(a[i], b[i], stackA, stackB)) return false;
      }
      return true;
    }

    // Plain objects: compare sorted keys for key-order independence
    const aKeys = Object.keys(a).sort();
    const bKeys = Object.keys(b).sort();

    if (aKeys.length !== bKeys.length) return false;

    for (let i = 0; i < aKeys.length; i++) {
      const key = aKeys[i];
      if (key !== bKeys[i]) return false;
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!semanticDeepEqual(a[key], b[key], stackA, stackB)) return false;
    }

    return true;
  } finally {
    stackA.pop();
    stackB.pop();
  }
}

function generateJavaScriptHarness({ sourceCode, functionName, tests, files = {} }) {
  const testsJson = JSON.stringify(tests);
  const filesJson = JSON.stringify(files || {});
  return `
const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');

// Multi-node workspace setup: unpack dependent source modules
const PROJECT_FILES = ${filesJson};
for (const [relPath, fileContent] of Object.entries(PROJECT_FILES)) {
  const cleanPath = path.normalize(relPath);
  if (!path.isAbsolute(cleanPath) && !cleanPath.startsWith('..') && cleanPath !== 'harness.js') {
    const dirName = path.dirname(cleanPath);
    if (dirName && dirName !== '.') {
      fs.mkdirSync(dirName, { recursive: true });
    }
    fs.writeFileSync(path.join(process.cwd(), cleanPath), fileContent, 'utf8');
  }
}

// Injected user solution
${sourceCode}

const TEST_SUITE = ${testsJson};

${normalizeOutput.toString()}

${safeJsonSanitize.toString()}

${semanticDeepEqual.toString()}

function runSuite() {
  const targetFn = (typeof ${functionName} === 'function') ? ${functionName} : (module.exports && module.exports.${functionName});
  const missingFnErr = (typeof targetFn !== 'function') ? "Function '${functionName}' is not defined in submission." : null;

  const results = [];
  for (let idx = 0; idx < TEST_SUITE.length; idx++) {
    const test = TEST_SUITE[idx];
    const name = test.name || \`Test #\${idx + 1}\`;
    const inputs = test.inputs || [];
    const expected = test.expected;
    const isHidden = Boolean(test.isHidden);

    if (missingFnErr) {
      results.push({
        index: idx + 1,
        name,
        passed: false,
        inputs: isHidden ? null : safeJsonSanitize(inputs),
        actual: null,
        expected: isHidden ? null : expected,
        durationMs: 0,
        isHidden,
        error: missingFnErr,
      });
      continue;
    }

    const t0 = performance.now();
    let passed = false;
    let actual = null;
    let errorMsg = null;

    try {
      actual = targetFn.apply(null, inputs);
      passed = semanticDeepEqual(actual, expected);
    } catch (err) {
      errorMsg = err.message || String(err);
      passed = false;
    }

    const durationMs = Number((performance.now() - t0).toFixed(2));
    results.push({
      index: idx + 1,
      name,
      passed,
      inputs: isHidden ? null : safeJsonSanitize(inputs),
      actual: isHidden ? null : safeJsonSanitize(actual),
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

function generatePythonModuleHarness({ moduleFile, entryPoint, files = {} }) {
  const filesJson = JSON.stringify(files || {});
  const modName = moduleFile ? moduleFile.replace(/\.py$/, "") : "module";
  return `
import sys
import json
import time
import os

PROJECT_FILES = json.loads(${JSON.stringify(filesJson)})
for rel_path, file_content in PROJECT_FILES.items():
    clean_path = os.path.normpath(rel_path)
    if not os.path.isabs(clean_path) and not clean_path.startswith("..") and clean_path != "harness.py":
        dir_name = os.path.dirname(clean_path)
        if dir_name:
            os.makedirs(dir_name, exist_ok=True)
        with open(clean_path, "w", encoding="utf-8") as _f:
            _f.write(file_content)

if "" not in sys.path:
    sys.path.insert(0, "")

results = []
t0 = time.perf_counter()
mod = None
try:
    mod = __import__("${modName}")
    dur = round((time.perf_counter() - t0) * 1000, 2)
    results.append({
        "index": 1,
        "name": f"Module Compilation & Syntax: ${moduleFile}",
        "passed": True,
        "inputs": ["import ${modName}"],
        "expected": "module loaded successfully",
        "actual": "module loaded successfully",
        "durationMs": dur,
        "error": None
    })
except Exception as e:
    dur = round((time.perf_counter() - t0) * 1000, 2)
    results.append({
        "index": 1,
        "name": f"Module Compilation & Syntax: ${moduleFile}",
        "passed": False,
        "inputs": ["import ${modName}"],
        "expected": "module loaded successfully",
        "actual": str(e),
        "durationMs": dur,
        "error": str(e)
    })

ep_name = "${entryPoint || ""}"
if ep_name and len(results) > 0 and results[0]["passed"]:
    t1 = time.perf_counter()
    has_ep = hasattr(mod, ep_name)
    dur1 = round((time.perf_counter() - t1) * 1000, 2)
    is_callable = callable(getattr(mod, ep_name, None)) if has_ep else False
    if has_ep and is_callable:
        results.append({
            "index": 2,
            "name": f"Exported Entry Point: {ep_name}()",
            "passed": True,
            "inputs": [f"callable(getattr(mod, '{ep_name}'))"],
            "expected": True,
            "actual": True,
            "durationMs": dur1,
            "error": None
        })
    else:
        results.append({
            "index": 2,
            "name": f"Exported Entry Point: {ep_name}()",
            "passed": False,
            "inputs": [f"callable(getattr(mod, '{ep_name}'))"],
            "expected": True,
            "actual": False,
            "durationMs": dur1,
            "error": f"Callable symbol '{ep_name}' not defined in ${modName}"
        })

print("===RESYNC_EVAL_START===")
print(json.dumps(results))
print("===RESYNC_EVAL_END===")
`;
}

function generateJavaScriptModuleHarness({ moduleFile, entryPoint, files = {} }) {
  const filesJson = JSON.stringify(files || {});
  const modRel = "./" + (moduleFile ? moduleFile.replace(/\.js$/, "") : "module");
  return `
const fs = require('fs');
const path = require('path');

const PROJECT_FILES = ${filesJson};
for (const [relPath, content] of Object.entries(PROJECT_FILES)) {
  const cleanPath = path.normalize(relPath);
  if (!path.isAbsolute(cleanPath) && !cleanPath.startsWith("..") && cleanPath !== "harness.js") {
    const dir = path.dirname(cleanPath);
    if (dir && dir !== ".") fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(cleanPath, content, "utf8");
  }
}

const results = [];
let mod = null;
const t0 = Date.now();
try {
  mod = require("${modRel}");
  const dur = Date.now() - t0;
  results.push({
    index: 1,
    name: "Module Compilation & Syntax: ${moduleFile}",
    passed: true,
    inputs: ["require('${modRel}')"],
    expected: "module loaded",
    actual: "module loaded",
    durationMs: dur,
    error: null
  });
} catch (e) {
  const dur = Date.now() - t0;
  results.push({
    index: 1,
    name: "Module Compilation & Syntax: ${moduleFile}",
    passed: false,
    inputs: ["require('${modRel}')"],
    expected: "module loaded",
    actual: e.message,
    durationMs: dur,
    error: e.message
  });
}

const ep = "${entryPoint || ""}";
if (ep && results.length > 0 && results[0].passed) {
  const t1 = Date.now();
  const fn = mod && (typeof mod === "function" ? mod : mod[ep]);
  const isCallable = typeof fn === "function";
  const dur1 = Date.now() - t1;
  results.push({
    index: 2,
    name: "Exported Entry Point: " + ep + "()",
    passed: isCallable,
    inputs: ["typeof mod['" + ep + "'] === 'function'"],
    expected: true,
    actual: isCallable,
    durationMs: dur1,
    error: isCallable ? null : "Symbol '" + ep + "' is not a function in ${moduleFile}"
  });
}

console.log("===RESYNC_EVAL_START===");
console.log(JSON.stringify(results));
console.log("===RESYNC_EVAL_END===");
`;
}

module.exports = {
  generatePythonHarness,
  generateJavaScriptHarness,
  generatePythonModuleHarness,
  generateJavaScriptModuleHarness,
  generateCHarness,
  generateCppHarness,
  generateJavaHarness,
  semanticDeepEqual,
  normalizeOutput,
};

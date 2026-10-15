/**
 * JavaScript / Node.js Execution Adapter
 * Executes JS code using isolated child process with Node.js.
 */

const fs = require("fs");
const path = require("path");
const { runCommand } = require("../local-sandbox");
const { RunnerResult } = require("../runner-contract");

class JavaScriptAdapter {
  constructor() {
    this.languageId = "javascript";
    this.runtimeName = "Node.js";
  }

  async execute({ workspaceDir, sourceCode, harnessCode = "", stdin = "", timeoutMs = 4000 }) {
    try {
      const solutionPath = path.join(workspaceDir, "solution.js");
      fs.writeFileSync(solutionPath, sourceCode, "utf8");

      let scriptToRun = "solution.js";
      if (harnessCode) {
        const harnessPath = path.join(workspaceDir, "harness.js");
        fs.writeFileSync(harnessPath, harnessCode, "utf8");
        scriptToRun = "harness.js";
      }

      const result = await runCommand({
        command: process.execPath, // uses active Node binary
        args: [
          "--no-deprecation",
          "--disallow-code-generation-from-strings",
          scriptToRun,
        ],
        cwd: workspaceDir,
        stdin,
        timeoutMs,
      });

      return result;
    } catch (err) {
      return new RunnerResult({
        success: false,
        exitCode: 1,
        stderr: `JavaScript adapter failure: ${err.message}`,
        error: err.message,
      });
    }
  }
}

module.exports = JavaScriptAdapter;

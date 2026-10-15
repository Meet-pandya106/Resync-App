/**
 * Python Execution Adapter
 * Executes Python code using isolated workspace and local Python 3 interpreter.
 */

const fs = require("fs");
const path = require("path");
const { runCommand } = require("../local-sandbox");
const { RunnerResult } = require("../runner-contract");

class PythonAdapter {
  constructor() {
    this.languageId = "python";
    this.runtimeName = "Python 3";
  }

  async execute({ workspaceDir, sourceCode, harnessCode = "", stdin = "", timeoutMs = 4000 }) {
    try {
      const solutionPath = path.join(workspaceDir, "solution.py");
      fs.writeFileSync(solutionPath, sourceCode, "utf8");

      let scriptToRun = "solution.py";
      if (harnessCode) {
        const harnessPath = path.join(workspaceDir, "harness.py");
        fs.writeFileSync(harnessPath, harnessCode, "utf8");
        scriptToRun = "harness.py";
      }

      // Execute python script
      const result = await runCommand({
        command: "python",
        args: [scriptToRun],
        cwd: workspaceDir,
        stdin,
        timeoutMs,
      });

      return result;
    } catch (err) {
      return new RunnerResult({
        success: false,
        exitCode: 1,
        stderr: `Python adapter failure: ${err.message}`,
        error: err.message,
      });
    }
  }
}

module.exports = PythonAdapter;

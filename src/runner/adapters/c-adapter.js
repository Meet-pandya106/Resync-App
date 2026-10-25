/**
 * C (C17) Execution Adapter
 * Compiles with gcc (native or WSL) and executes compiled binary.
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { runCommand } = require("../local-sandbox");
const { RunnerResult } = require("../runner-contract");

let hasNativeGcc = null;
let hasWslGcc = null;

function detectCompiler() {
  if (hasNativeGcc !== null) return { native: hasNativeGcc, wsl: hasWslGcc };
  try {
    execSync("gcc --version", { timeout: 1000, stdio: "ignore" });
    hasNativeGcc = true;
    hasWslGcc = false;
  } catch (e) {
    hasNativeGcc = false;
    try {
      execSync("wsl gcc --version", { timeout: 1000, stdio: "ignore" });
      hasWslGcc = true;
    } catch (e2) {
      hasWslGcc = false;
    }
  }
  return { native: hasNativeGcc, wsl: hasWslGcc };
}

class CAdapter {
  constructor() {
    this.languageId = "c";
    this.runtimeName = "GCC C17";
  }

  async execute({ workspaceDir, sourceCode, harnessCode = "", stdin = "", timeoutMs = 5000 }) {
    const { native, wsl } = detectCompiler();

    if (!native && !wsl) {
      return new RunnerResult({
        success: false,
        exitCode: 1,
        stderr: "C compiler (gcc) not found on host PATH or WSL.",
        error: "COMPILER_NOT_FOUND",
      });
    }

    try {
      const codeToRun = harnessCode || sourceCode;
      const srcPath = path.join(workspaceDir, "main.c");
      fs.writeFileSync(srcPath, codeToRun, "utf8");

      const cFiles = fs.readdirSync(workspaceDir).filter((f) => f.endsWith(".c"));
      const srcFiles = Array.from(new Set(["main.c", ...cFiles]));

      if (native) {
        // Native Windows GCC
        const outBin = path.join(workspaceDir, "main.exe");
        const compile = await runCommand({
          command: "gcc",
          args: ["-O2", "-std=c17", "-Wall", "-I.", ...srcFiles, "-o", "main.exe"],
          cwd: workspaceDir,
          timeoutMs: 4000,
        });

        if (!compile.success) {
          return new RunnerResult({
            success: false,
            exitCode: compile.exitCode || 1,
            stderr: compile.stderr || "C compilation failed.",
            error: "COMPILATION_ERROR",
          });
        }

        return await runCommand({
          command: outBin,
          args: [],
          cwd: workspaceDir,
          stdin,
          timeoutMs,
        });
      } else {
        // WSL GCC fallback
        // Convert Windows path to WSL path: e.g. C:\Users\... -> /mnt/c/Users/...
        const wslPath = workspaceDir
          .replace(/^([A-Za-z]):/, (_, drive) => `/mnt/${drive.toLowerCase()}`)
          .replace(/\\/g, "/");

        const compileCmd = `cd "${wslPath}" && gcc -O2 -std=c17 -Wall -I. ${srcFiles.join(" ")} -o main`;
        const compile = await runCommand({
          command: "wsl",
          args: ["bash", "-c", compileCmd],
          cwd: workspaceDir,
          timeoutMs: 4000,
        });

        if (!compile.success) {
          return new RunnerResult({
            success: false,
            exitCode: compile.exitCode || 1,
            stderr: compile.stderr || "C compilation failed (WSL).",
            error: "COMPILATION_ERROR",
          });
        }

        const runCmd = `cd "${wslPath}" && ./main`;
        return await runCommand({
          command: "wsl",
          args: ["bash", "-c", runCmd],
          cwd: workspaceDir,
          stdin,
          timeoutMs,
        });
      }
    } catch (err) {
      return new RunnerResult({
        success: false,
        exitCode: 1,
        stderr: `C adapter failure: ${err.message}`,
        error: err.message,
      });
    }
  }
}

module.exports = CAdapter;

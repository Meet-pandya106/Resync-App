/**
 * C++ (C++17) Execution Adapter
 * Compiles with g++ (native or WSL) and executes compiled binary.
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { runCommand } = require("../local-sandbox");
const { RunnerResult } = require("../runner-contract");

let hasNativeGpp = null;
let hasWslGpp = null;

function detectCompiler() {
  if (hasNativeGpp !== null) return { native: hasNativeGpp, wsl: hasWslGpp };
  try {
    execSync("g++ --version", { timeout: 1000, stdio: "ignore" });
    hasNativeGpp = true;
    hasWslGpp = false;
  } catch (e) {
    hasNativeGpp = false;
    try {
      execSync("wsl g++ --version", { timeout: 1000, stdio: "ignore" });
      hasWslGpp = true;
    } catch (e2) {
      hasWslGpp = false;
    }
  }
  return { native: hasNativeGpp, wsl: hasWslGpp };
}

class CppAdapter {
  constructor() {
    this.languageId = "cpp";
    this.runtimeName = "GCC C++17";
  }

  async execute({ workspaceDir, sourceCode, harnessCode = "", stdin = "", timeoutMs = 5000 }) {
    const { native, wsl } = detectCompiler();

    if (!native && !wsl) {
      return new RunnerResult({
        success: false,
        exitCode: 1,
        stderr: "C++ compiler (g++) not found on host PATH or WSL.",
        error: "COMPILER_NOT_FOUND",
      });
    }

    try {
      const codeToRun = harnessCode || sourceCode;
      const srcPath = path.join(workspaceDir, "main.cpp");
      fs.writeFileSync(srcPath, codeToRun, "utf8");

      const cppFiles = fs.readdirSync(workspaceDir).filter((f) => f.endsWith(".cpp"));
      const srcFiles = Array.from(new Set(["main.cpp", ...cppFiles]));

      if (native) {
        const outBin = path.join(workspaceDir, "main.exe");
        const compile = await runCommand({
          command: "g++",
          args: ["-O2", "-std=c++17", "-Wall", "-I.", ...srcFiles, "-o", "main.exe"],
          cwd: workspaceDir,
          timeoutMs: 4000,
        });

        if (!compile.success) {
          return new RunnerResult({
            success: false,
            exitCode: compile.exitCode || 1,
            stderr: compile.stderr || "C++ compilation failed.",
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
        const wslPath = workspaceDir
          .replace(/^([A-Za-z]):/, (_, drive) => `/mnt/${drive.toLowerCase()}`)
          .replace(/\\/g, "/");

        const compileCmd = `cd "${wslPath}" && g++ -O2 -std=c++17 -Wall -I. ${srcFiles.join(" ")} -o main`;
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
            stderr: compile.stderr || "C++ compilation failed (WSL).",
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
        stderr: `C++ adapter failure: ${err.message}`,
        error: err.message,
      });
    }
  }
}

module.exports = CppAdapter;

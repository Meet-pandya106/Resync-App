/**
 * Java Execution Adapter
 * Compiles using javac and executes with memory-capped java runtime.
 */

const fs = require("fs");
const path = require("path");
const { runCommand } = require("../local-sandbox");
const { RunnerResult } = require("../runner-contract");

class JavaAdapter {
  constructor() {
    this.languageId = "java";
    this.runtimeName = "OpenJDK Java 17+";
  }

  async execute({ workspaceDir, sourceCode, harnessCode = "", stdin = "", timeoutMs = 6000 }) {
    try {
      const solutionPath = path.join(workspaceDir, "Solution.java");
      fs.writeFileSync(solutionPath, sourceCode, "utf8");

      let mainClass = "Solution";

      if (harnessCode) {
        const harnessPath = path.join(workspaceDir, "Runner.java");
        fs.writeFileSync(harnessPath, harnessCode, "utf8");
        mainClass = "Runner";
      }

      // Discover all .java files in the workspace (including companion modules)
      const javaFiles = fs.readdirSync(workspaceDir).filter((f) => f.endsWith(".java"));
      const filesToCompile = Array.from(new Set(["Solution.java", ...javaFiles, ...(harnessCode ? ["Runner.java"] : [])]));

      const javaBin = process.env.JAVA_HOME
        ? path.join(process.env.JAVA_HOME, "bin", "java")
        : "java";
      const javacBin = process.env.JAVA_HOME
        ? path.join(process.env.JAVA_HOME, "bin", "javac")
        : "javac";

      // 1. Compilation step
      const compileResult = await runCommand({
        command: javacBin,
        args: ["-encoding", "UTF-8", ...filesToCompile],
        cwd: workspaceDir,
        timeoutMs: Math.min(timeoutMs, 6000),
      });

      if (!compileResult.success) {
        return new RunnerResult({
          success: false,
          exitCode: compileResult.exitCode || 1,
          stderr: compileResult.stderr || "Java compilation failed.",
          durationMs: compileResult.durationMs,
          error: "COMPILATION_ERROR",
        });
      }

      // 2. Execution step with memory limit (-Xmx128m) and classpath set to current directory
      const runResult = await runCommand({
        command: javaBin,
        args: ["-cp", ".", "-Xmx128m", "-XX:+UseSerialGC", mainClass],
        cwd: workspaceDir,
        stdin,
        timeoutMs,
      });

      return runResult;
    } catch (err) {
      return new RunnerResult({
        success: false,
        exitCode: 1,
        stderr: `Java adapter failure: ${err.message}`,
        error: err.message,
      });
    }
  }
}

module.exports = JavaAdapter;

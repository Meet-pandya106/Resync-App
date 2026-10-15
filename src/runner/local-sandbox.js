/**
 * Re-Sync Local Sandbox Utilities
 * Provides isolated workspace directories, secret-stripped execution environments,
 * output buffer guards, and fail-safe process termination.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { spawn, execSync } = require("child_process");
const { RunnerResult, DEFAULT_TIMEOUT_MS, MAX_OUTPUT_BYTES } = require("./runner-contract");

const BASE_SANDBOX_DIR = path.join(os.tmpdir(), "resync-sandbox");

// Ensure base sandbox directory exists
if (!fs.existsSync(BASE_SANDBOX_DIR)) {
  try {
    fs.mkdirSync(BASE_SANDBOX_DIR, { recursive: true });
  } catch (e) {
    // ignore
  }
}

/**
 * Creates an ephemeral, isolated workspace directory.
 */
function createWorkspace() {
  const runId = `run-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const workspaceDir = path.join(BASE_SANDBOX_DIR, runId);
  fs.mkdirSync(workspaceDir, { recursive: true });
  return {
    runId,
    workspaceDir,
    cleanup: () => {
      try {
        if (fs.existsSync(workspaceDir)) {
          fs.rmSync(workspaceDir, { recursive: true, force: true });
        }
      } catch (err) {
        // Silently ignore cleanup retry errors
      }
    },
  };
}

/**
 * Constructs an environment object stripped of all sensitive application credentials.
 */
function getStrippedEnvironment() {
  const safeEnv = {};
  const ALLOWED_VARS = [
    "PATH",
    "Path",
    "PATHEXT",
    "SYSTEMROOT",
    "SystemRoot",
    "TEMP",
    "TMP",
    "COMSPEC",
    "ComSpec",
    "HOME",
    "USERPROFILE",
    "HOMEDRIVE",
    "HOMEPATH",
    "WINDIR",
    "NODE_PATH",
    "DOTNET_ROOT",
    "JAVA_HOME",
    "WSL_DISTRO_NAME",
  ];

  for (const key of ALLOWED_VARS) {
    if (process.env[key] !== undefined) {
      safeEnv[key] = process.env[key];
    }
  }

  // Explicit safety flags
  safeEnv.PYTHONUNBUFFERED = "1";
  safeEnv.PYTHONDONTWRITEBYTECODE = "1";
  safeEnv.DOTNET_NOLOGO = "1";
  safeEnv.DOTNET_CLI_TELEMETRY_OPTOUT = "1";

  return safeEnv;
}

/**
 * Safely kills a process and its children.
 */
function killProcessTree(pid) {
  try {
    if (process.platform === "win32") {
      execSync(`taskkill /F /T /PID ${pid} 2>nul`);
    } else {
      process.kill(-pid, "SIGKILL");
    }
  } catch (e) {
    try {
      process.kill(pid, "SIGKILL");
    } catch (ignore) {}
  }
}

/**
 * Spawns an isolated command inside a workspace.
 */
function runCommand({ command, args, cwd, stdin = "", timeoutMs = DEFAULT_TIMEOUT_MS }) {
  return new Promise((resolve) => {
    const startTime = Date.now();
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let memoryExceeded = false;
    let settled = false;

    const env = getStrippedEnvironment();

    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (err) {
      return resolve(
        new RunnerResult({
          success: false,
          exitCode: 1,
          stderr: `Failed to spawn runtime: ${err.message}`,
          durationMs: Date.now() - startTime,
          error: err.message,
        })
      );
    }

    const timer = setTimeout(() => {
      timedOut = true;
      if (child.pid) {
        killProcessTree(child.pid);
      }
    }, timeoutMs);

    if (stdin && child.stdin) {
      try {
        child.stdin.write(stdin);
        child.stdin.end();
      } catch (e) {
        // stream may already be closed
      }
    }

    child.stdout.on("data", (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES) {
        stdout += chunk.toString("utf8");
      }
    });

    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES) {
        stderr += chunk.toString("utf8");
      }
    });

    child.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(
          new RunnerResult({
            success: false,
            exitCode: 1,
            stdout,
            stderr: stderr || err.message,
            durationMs: Date.now() - startTime,
            error: err.message,
          })
        );
      }
    });

    child.on("close", (code, signal) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        const durationMs = Date.now() - startTime;

        if (timedOut) {
          resolve(
            new RunnerResult({
              success: false,
              exitCode: null,
              stdout,
              stderr: (stderr + "\nExecution timed out (Time Limit Exceeded).").trim(),
              durationMs,
              timedOut: true,
              error: "TIME_LIMIT_EXCEEDED",
            })
          );
        } else {
          resolve(
            new RunnerResult({
              success: code === 0,
              exitCode: code,
              stdout,
              stderr,
              durationMs,
              timedOut: false,
              memoryExceeded,
            })
          );
        }
      }
    });
  });
}

module.exports = {
  createWorkspace,
  getStrippedEnvironment,
  runCommand,
  killProcessTree,
};

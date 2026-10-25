/**
 * Re-Sync Local Sandbox Utilities
 * 
 * SECURITY NOTICE & ARCHITECTURAL BOUNDARY:
 * Local child-process execution runs with the permissions of the local user OS account
 * and is intended strictly for development, offline practice, and single-user verification.
 * It is NOT a hardened multi-tenant security sandbox against malicious users on untrusted servers.
 * Production multi-tenant security requires isolated container runners (e.g., gVisor, Docker, nsjail)
 * running on isolated remote worker nodes.
 *
 * Provides ephemeral workspace directories, secret-stripped execution environments,
 * strict output buffer guards, and fail-safe process tree termination.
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
 * Unpacks normalized relative files into the ephemeral workspace directory.
 * Defends against path traversal, absolute paths, null bytes, and collisions with reserved harness files.
 */
function unpackWorkspaceFiles(workspaceDir, files) {
  if (!files || typeof files !== "object") return;
  const reserved = new Set(["harness.py", "harness.js", "Runner.java", "main.exe", "main"]);
  const resolvedBase = path.resolve(workspaceDir);

  const entries = Object.entries(files);
  if (entries.length > 50) {
    throw new Error("Workspace file count limit exceeded (max 50 files).");
  }

  for (const [relPath, content] of entries) {
    if (typeof content !== "string") continue;
    if (typeof relPath !== "string" || !relPath.trim()) continue;
    if (content.length > 65536) {
      throw new Error(`File '${relPath}' exceeds maximum allowed size (64KB).`);
    }

    // Strip null bytes and normalize
    const sanitized = relPath.replace(/\0/g, "").trim();
    const normalized = path.normalize(sanitized);

    // Reject absolute paths, traversal, drive letters
    if (
      path.isAbsolute(normalized) ||
      normalized.startsWith("..") ||
      normalized.split(path.sep).includes("..") ||
      /^[a-zA-Z]:/.test(normalized)
    ) {
      continue;
    }

    const basename = path.basename(normalized);
    if (reserved.has(basename)) {
      continue;
    }

    const targetPath = path.resolve(resolvedBase, normalized);
    if (!targetPath.startsWith(resolvedBase + path.sep)) {
      continue;
    }

    const parentDir = path.dirname(targetPath);
    if (parentDir && parentDir !== resolvedBase) {
      fs.mkdirSync(parentDir, { recursive: true });
    }

    fs.writeFileSync(targetPath, content, "utf8");
  }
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

    let outputExceeded = false;

    const handleChunk = (chunk, isStderr) => {
      const current = isStderr ? stderr : stdout;
      if (current.length >= MAX_OUTPUT_BYTES) {
        if (!outputExceeded) {
          outputExceeded = true;
          const warning = "\n[OUTPUT LIMIT EXCEEDED - TRUNCATED]";
          if (isStderr) stderr += warning;
          else stdout += warning;
          if (child.pid) {
            killProcessTree(child.pid);
          }
        }
        return;
      }

      const str = chunk.toString("utf8");
      const remaining = MAX_OUTPUT_BYTES - current.length;
      if (str.length > remaining) {
        if (isStderr) {
          stderr += str.slice(0, remaining) + "\n[OUTPUT LIMIT EXCEEDED - TRUNCATED]";
        } else {
          stdout += str.slice(0, remaining) + "\n[OUTPUT LIMIT EXCEEDED - TRUNCATED]";
        }
        outputExceeded = true;
        if (child.pid) {
          killProcessTree(child.pid);
        }
      } else {
        if (isStderr) stderr += str;
        else stdout += str;
      }
    };

    child.stdout.on("data", (chunk) => handleChunk(chunk, false));
    child.stderr.on("data", (chunk) => handleChunk(chunk, true));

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
  unpackWorkspaceFiles,
  getStrippedEnvironment,
  runCommand,
  killProcessTree,
};

/**
 * Re-Sync Execution Runner Contract
 * Standardized interface for language-specific execution adapters.
 */

class RunnerResult {
  constructor({
    success = false,
    exitCode = null,
    stdout = "",
    stderr = "",
    durationMs = 0,
    timedOut = false,
    memoryExceeded = false,
    error = null,
  }) {
    this.success = success;
    this.exitCode = exitCode;
    this.stdout = stdout;
    this.stderr = stderr;
    this.durationMs = durationMs;
    this.timedOut = timedOut;
    this.memoryExceeded = memoryExceeded;
    this.error = error;
  }
}

const SUPPORTED_LANGUAGES = Object.freeze([
  "python",
  "javascript",
  "java",
  "csharp",
  "c",
  "cpp",
]);

const DEFAULT_TIMEOUT_MS = 4000;
const MAX_OUTPUT_BYTES = 64 * 1024; // 64 KB

module.exports = {
  RunnerResult,
  SUPPORTED_LANGUAGES,
  DEFAULT_TIMEOUT_MS,
  MAX_OUTPUT_BYTES,
};

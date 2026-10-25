/**
 * Re-Sync Unified Code Execution Service
 * Handles ephemeral sandbox lifecycle, workspace creation, adapter dispatch,
 * process containment, and workspace teardown.
 */

const { createWorkspace, unpackWorkspaceFiles } = require("./local-sandbox");
const { getAdapter } = require("./adapters");
const { RunnerResult, SUPPORTED_LANGUAGES, DEFAULT_TIMEOUT_MS } = require("./runner-contract");

async function executeSubmission({
  languageId,
  sourceCode,
  harnessCode = "",
  files = {},
  stdin = "",
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const adapter = getAdapter(languageId);

  if (!adapter) {
    return new RunnerResult({
      success: false,
      exitCode: 1,
      stderr: `Unsupported language: '${languageId}'. Supported: ${SUPPORTED_LANGUAGES.join(", ")}`,
      error: "UNSUPPORTED_LANGUAGE",
    });
  }

  const workspace = createWorkspace();
  try {
    // Unpack multi-node workspace files safely into workspace directory
    if (files && typeof files === "object" && Object.keys(files).length > 0) {
      unpackWorkspaceFiles(workspace.workspaceDir, files);
    }

    const result = await adapter.execute({
      workspaceDir: workspace.workspaceDir,
      sourceCode,
      harnessCode,
      files,
      stdin,
      timeoutMs,
    });
    return result;
  } finally {
    workspace.cleanup();
  }
}

module.exports = {
  executeSubmission,
  SUPPORTED_LANGUAGES,
};

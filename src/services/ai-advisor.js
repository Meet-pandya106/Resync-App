/**
 * Re-Sync Autonomous AI Advisory & Socratic Diagnostic Service
 * Strictly enforces a $0 recurring cost financial boundary.
 * All operations are restricted to allowlisted OpenRouter :free models.
 * Paid model fallbacks are permanently disabled.
 */

const APPROVED_FREE_MODELS = Object.freeze([
  "nvidia/nemotron-3.5-lightning:free",
  "cohere/north-mini-code:free",
  "liquid/lfm-2.5-2.6b:free",
  "google/gemma-4-26b-a4b-it:free",
  "google/gemma-4-31b-it:free",
  "dots-studio/dots-3-note-preview:free",
  "meta-llama/llama-3.2-3b-instruct:free",
  "meta-llama/llama-3.1-8b-instruct:free",
  "google/gemini-2.0-flash-exp:free",
  "google/gemini-2.0-flash-thinking-exp:free",
  "mistralai/mistral-7b-instruct:free",
  "qwen/qwen-2.5-coder-32b-instruct:free",
]);

const DEFAULT_FREE_MODEL = "nvidia/nemotron-3.5-lightning:free";
const MAX_CODE_CHARS = 4000;

class AIAdvisorService {
  constructor(options = {}) {
    this.apiKey = options.apiKey || process.env.OPENROUTER_API_KEY || "";
    this.model = options.model || process.env.OPENROUTER_MODEL || DEFAULT_FREE_MODEL;
    this.timeoutMs = options.timeoutMs || 15000;
  }

  /**
   * Validates that the target model is explicitly allowlisted as zero-cost.
   */
  assertZeroCostModel(modelName) {
    if (!APPROVED_FREE_MODELS.includes(modelName)) {
      throw new Error(
        `[FINANCIAL GUARD] Non-free model '${modelName}' rejected. Only allowlisted ':free' models are permitted: ${APPROVED_FREE_MODELS.join(", ")}`
      );
    }
    return true;
  }

  /**
   * Generates Socratic diagnostic advice (Mode B) for failed test runs.
   */
  async diagnoseFailure({
    challengeId,
    languageId,
    sourceCode,
    testResults = [],
    modelOverride = null,
  }) {
    if (!this.apiKey || this.apiKey.includes("YOUR_")) {
      return {
        available: false,
        error: "AI_SERVICE_UNCONFIGURED",
        message: "AI diagnostic service is unconfigured. Set OPENROUTER_API_KEY in server environment.",
      };
    }

    const selectedModel = modelOverride || this.model;
    // Enforce fail-closed zero-cost financial policy
    this.assertZeroCostModel(selectedModel);

    // Prompt injection defense: sanitize and wrap in XML CDATA
    const sanitizedCode = String(sourceCode || "").slice(0, MAX_CODE_CHARS).replace(/\]\]>/g, "]]&gt;");
    const failedTests = testResults.filter((t) => !t.passed).slice(0, 5);

    const systemPrompt = `You are the Re-Sync Autonomous Security & Code Diagnostic Advisor.
Your objective is to provide Socratic, security-conscious debugging guidance to a student developer.
RULES:
1. Do NOT provide complete code solutions or answers. Guide the operator with Socratic hints, invariant explanations, and root-cause analysis.
2. Analyze why the behavioral tests failed based on the provided inputs and outputs.
3. Highlight boundary conditions, type invariants, or memory safety/injection risks.
4. Output MUST be valid JSON conforming strictly to this format:
{
  "summary": "Concise 1-2 sentence diagnosis of what failed",
  "diagnosis": "Detailed breakdown of the root cause and violated invariant",
  "threat_analysis": "Security or architectural implications of this issue",
  "socratic_hints": ["Hint 1: Check how...", "Hint 2: What happens when..."]
}`;

    const userPrompt = `A code submission for challenge '${challengeId}' (${languageId}) failed behavioral tests.
<student_submission>
<![CDATA[
${sanitizedCode}
]]>
</student_submission>

<failed_test_summary>
${JSON.stringify(failedTests, null, 2)}
</failed_test_summary>

Provide structured Socratic diagnosis in valid JSON format.`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://github.com/resync/resync-app",
          "X-Title": "Re-Sync Secure Coding Simulator ($0 Budget Edition)",
        },
        body: JSON.stringify({
          model: selectedModel,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.2,
          response_format: { type: "json_object" },
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errorText = await response.text();
        return {
          available: false,
          error: "UPSTREAM_AI_ERROR",
          status: response.status,
          message: `OpenRouter returned status ${response.status}. Core verification remains active.`,
        };
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        return {
          available: false,
          error: "EMPTY_AI_RESPONSE",
          message: "AI provider returned empty response payload.",
        };
      }

      const parsed = JSON.parse(content);
      // Validate schema
      return {
        available: true,
        model: selectedModel,
        summary: String(parsed.summary || "Test assertion failure detected."),
        diagnosis: String(parsed.diagnosis || "Code behavior diverged from expected challenge contract."),
        threat_analysis: String(parsed.threat_analysis || "Input validation or state consistency boundary."),
        socratic_hints: Array.isArray(parsed.socratic_hints) ? parsed.socratic_hints : ["Review failed test input/output pairs."],
      };
    } catch (err) {
      clearTimeout(timer);
      const isTimeout = err.name === "AbortError";
      return {
        available: false,
        error: isTimeout ? "AI_TIMEOUT" : "AI_NETWORK_ERROR",
        message: isTimeout
          ? "AI advisory service timed out. Deterministic evaluation is unaffected."
          : `Diagnostic uplink failed: ${err.message}`,
      };
    }
  }
}

module.exports = {
  AIAdvisorService,
  APPROVED_FREE_MODELS,
  DEFAULT_FREE_MODEL,
};

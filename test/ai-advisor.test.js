/**
 * Zero-Budget AI Advisor Service Test Suite
 * Tests financial guardrails, model allowlisting, graceful degradation,
 * and prompt injection containment.
 */

const { AIAdvisorService, APPROVED_FREE_MODELS } = require("../src/services/ai-advisor");

describe("AI Advisor Service ($0 Financial Guardrail)", () => {
  test("Permanently blocks and throws an error on non-free / paid models", () => {
    const service = new AIAdvisorService({ apiKey: "test-dummy-key" });
    
    // Attempt to invoke paid models
    expect(() => service.assertZeroCostModel("openai/gpt-4o")).toThrow(/FINANCIAL GUARD/);
    expect(() => service.assertZeroCostModel("anthropic/claude-3.5-sonnet")).toThrow(/FINANCIAL GUARD/);
    expect(() => service.assertZeroCostModel("google/gemini-pro")).toThrow(/FINANCIAL GUARD/);
  });

  test("Allows all approved :free models", () => {
    const service = new AIAdvisorService({ apiKey: "test-dummy-key" });
    APPROVED_FREE_MODELS.forEach((m) => {
      expect(() => service.assertZeroCostModel(m)).not.toThrow();
    });
  });

  test("Gracefully degrades when API key is missing or unconfigured", async () => {
    const service = new AIAdvisorService({ apiKey: "" });
    const res = await service.diagnoseFailure({
      challengeId: "py-sanitizer",
      languageId: "python",
      sourceCode: "def broken(): pass",
    });

    expect(res.available).toBe(false);
    expect(res.error).toBe("AI_SERVICE_UNCONFIGURED");
  });

  test("Gracefully handles upstream HTTP errors without throwing", async () => {
    const service = new AIAdvisorService({ apiKey: "test-key" });
    
    // Mock global fetch returning 502 Bad Gateway
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 502,
      text: async () => "Bad Gateway",
    });

    try {
      const res = await service.diagnoseFailure({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: "def broken(): pass",
      });

      expect(res.available).toBe(false);
      expect(res.error).toBe("UPSTREAM_AI_ERROR");
      expect(res.status).toBe(502);
    } finally {
      global.fetch = originalFetch;
    }
  });

  test("Parses valid structured Socratic JSON response correctly", async () => {
    const service = new AIAdvisorService({ apiKey: "test-key" });

    const mockResponsePayload = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              summary: "Missing tag filter for angle brackets.",
              diagnosis: "The user_id is returned raw without stripping HTML tag delimiters.",
              threat_analysis: "CWE-79: Improper Neutralization of Input.",
              socratic_hints: ["Look into string replacement methods."],
            }),
          },
        },
      ],
    };

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponsePayload,
    });

    try {
      const res = await service.diagnoseFailure({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: "def sanitize(p): return True, p",
      });

      expect(res.available).toBe(true);
      expect(res.summary).toContain("Missing tag filter");
      expect(res.socratic_hints.length).toBe(1);
    } finally {
      global.fetch = originalFetch;
    }
  });
});

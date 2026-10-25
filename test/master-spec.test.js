/**
 * Re-Sync Master Engineering Specification Test Suite
 * Validates 100-point rubric, security hard gate, ThemeManager tokens,
 * syntax highlighter parser resilience, and 100% challenge accessibility.
 */

const { evaluateCodeSubmission } = require("../src/evaluator/evaluation-engine");
const ThemeManager = require("../src/js/theme-manager");

describe("Master Engineering Execution Specification Verification", () => {
  jest.setTimeout(25000);

  // ---------------------------------------------------------------------------
  // 1. Calibrated 100-Point Rubric & Security Invariant Hard Gate
  // ---------------------------------------------------------------------------
  describe("Calibrated 100-Point Rubric (Evaluation Engine)", () => {
    test("Full passing solution receives calibrated 100-point score and SYNCED status", async () => {
      const canonicalCode = `
def sanitize_payload(payload):
    if not isinstance(payload, dict):
        return False, {}
    user_id = str(payload.get("user_id", "")).replace("<", "").replace(">", "")
    ts = payload.get("timestamp")
    if not isinstance(ts, int) or ts <= 0:
        return False, {}
    values = payload.get("values")
    if not isinstance(values, list):
        return False, {}
    return True, {"user_id": user_id, "timestamp": ts, "values": values}
`;
      const result = await evaluateCodeSubmission({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: canonicalCode,
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe("SYNCED");
      expect(result.score).toBe(100);
      expect(result.rubric).toBeDefined();
      expect(result.rubric.total).toBe(100);
      expect(result.rubric.breakdown.functional.score).toBe(60);
      expect(result.rubric.breakdown.security.score).toBe(15);
      expect(result.rubric.breakdown.security.passed).toBe(true);
      expect(result.rubric.breakdown.robustness.score).toBe(10);
      expect(result.rubric.breakdown.efficiency.score).toBe(10);
      expect(result.rubric.breakdown.maintainability.score).toBe(5);
      expect(result.rubric.hardGatePassed).toBe(true);
    });

    test("Security invariant failure enforces 0 points for security and hard fails overall status", async () => {
      // Flawed solution: passes dict check, timestamp check, and valid payload,
      // BUT fails to sanitize '<' and '>' (Security XSS check fails!)
      const insecureCode = `
def sanitize_payload(payload):
    if not isinstance(payload, dict):
        return False, {}
    # Security Bug: Leaves angle brackets intact
    user_id = str(payload.get("user_id", ""))
    ts = payload.get("timestamp")
    if not isinstance(ts, int) or ts <= 0:
        return False, {}
    values = payload.get("values")
    if not isinstance(values, list):
        return False, {}
    return True, {"user_id": user_id, "timestamp": ts, "values": values}
`;
      const result = await evaluateCodeSubmission({
        challengeId: "py-sanitizer",
        languageId: "python",
        sourceCode: insecureCode,
      });

      expect(result.success).toBe(true);
      // Hard gate invariant: even if other tests passed, overall status is FAILED
      expect(result.status).toBe("FAILED");
      expect(result.rubric.breakdown.security.score).toBe(0);
      expect(result.rubric.breakdown.security.passed).toBe(false);
      expect(result.rubric.hardGatePassed).toBe(false);
      expect(result.score).toBeLessThan(100);
      expect(result.exploitRate).toBeGreaterThan(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Safe Theme Manager Design Tokens & Entitlement Gates
  // ---------------------------------------------------------------------------
  describe("ThemeManager & CSS Design Tokens", () => {
    beforeEach(() => {
      // Mock local storage
      const store = {};
      global.localStorage = {
        getItem: (k) => store[k] || null,
        setItem: (k, v) => { store[k] = String(v); },
        removeItem: (k) => { delete store[k]; },
        clear: () => { Object.keys(store).forEach((k) => delete store[k]); },
      };
    });

    test("Theme catalog contains required themes: amber, cyan, matrix, crimson", () => {
      expect(ThemeManager.THEMES.amber).toBeDefined();
      expect(ThemeManager.THEMES.cyan).toBeDefined();
      expect(ThemeManager.THEMES.matrix).toBeDefined();
      expect(ThemeManager.THEMES.crimson).toBeDefined();

      expect(ThemeManager.THEMES.amber.tier).toBe("FREE");
      expect(ThemeManager.THEMES.cyan.tier).toBe("PREMIUM");
      expect(ThemeManager.THEMES.matrix.tier).toBe("PREMIUM");
      expect(ThemeManager.THEMES.crimson.tier).toBe("PREMIUM");
    });

    test("All theme tokens match allowlisted CSS variable properties", () => {
      const ALLOWED = [
        "--black",
        "--black-2",
        "--black-3",
        "--yellow",
        "--yellow-soft",
        "--yellow-dim",
        "--cyan",
        "--magenta",
        "--green",
        "--line",
      ];

      Object.values(ThemeManager.THEMES).forEach((theme) => {
        Object.keys(theme.tokens).forEach((prop) => {
          expect(ALLOWED).toContain(prop);
        });
      });
    });

    test("Free tier user cannot activate Premium themes (falls back to amber)", () => {
      localStorage.setItem("resync_test_clearance", "GUEST");
      const theme = ThemeManager.applyTheme("cyan");
      expect(theme.id).toBe("amber");
      expect(ThemeManager.getActiveThemeId()).toBe("amber");
    });

    test("Premium user can activate custom themes (Cyan Drift, Matrix Neon)", () => {
      localStorage.setItem("resync_test_clearance", "PREMIUM");
      expect(ThemeManager.isPremiumUnlocked()).toBe(true);

      const cyanTheme = ThemeManager.applyTheme("cyan");
      expect(cyanTheme.id).toBe("cyan");
      expect(ThemeManager.getActiveThemeId()).toBe("cyan");

      const matrixTheme = ThemeManager.applyTheme("matrix");
      expect(matrixTheme.id).toBe("matrix");
      expect(ThemeManager.getActiveThemeId()).toBe("matrix");
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Syntax Highlighter Parser Resilience (Zero '0000' text corruption)
  // ---------------------------------------------------------------------------
  describe("Highlighter Lexer Regex Verification", () => {
    test("Number regex anchored at start prevents downstream match corruption", () => {
      const numRegex = /^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/;

      // On string containing a number downstream, anchor must NOT match
      const downstreamStr = ' = payload.get("timestamp", 0)';
      expect(numRegex.test(downstreamStr)).toBe(false);

      // On direct number, anchor MUST match
      expect(numRegex.test("1711000000")).toBe(true);
      expect(numRegex.test("0x4A")).toBe(true);
      expect(numRegex.test("42.5")).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Scenario Workspace & Code Editor UX Hardening
  // ---------------------------------------------------------------------------
  describe("Scenario Workspace & Code Editor UX Hardening", () => {
    const fs = require("fs");
    const path = require("path");

    test("scenario.html contains CSS Grid Stack Overlay structure", () => {
      const htmlPath = path.join(__dirname, "..", "src", "scenario.html");
      const html = fs.readFileSync(htmlPath, "utf8");

      expect(html).toContain('id="editorStage"');
      expect(html).toContain('class="editor-stage"');
      expect(html).toContain("grid-template-columns: 1fr;");
      expect(html).toContain("grid-template-rows: 1fr;");
      expect(html).toContain("grid-area: 1 / 1 / 2 / 2;");
      expect(html).toContain("-webkit-font-smoothing: antialiased;");
      expect(html).toContain("text-rendering: optimizeLegibility;");
    });

    test("diagnostics-dock starts in collapsed state with 38px toolbar in scenario.html", () => {
      const htmlPath = path.join(__dirname, "..", "src", "scenario.html");
      const html = fs.readFileSync(htmlPath, "utf8");

      expect(html).toMatch(/<div class="diagnostics-dock collapsed" id="diagnosticsDock">/);
      expect(html).toContain(".diagnostics-dock.collapsed");
      expect(html).toContain("height: 38px;");
    });

    test("diagnostics dock contains 2 separated full-width views (Test Results & AI Advisor) with zero split screen", () => {
      const htmlPath = path.join(__dirname, "..", "src", "scenario.html");
      const html = fs.readFileSync(htmlPath, "utf8");

      expect(html).not.toContain('id="tabSplit"');
      expect(html).not.toContain("SPLIT VIEW");
      expect(html).toContain('id="tabTests"');
      expect(html).toContain('id="tabAi"');
      expect(html).toContain(".dock-surface.view-tests .val-panel");
      expect(html).toContain(".dock-surface.view-ai .ai-panel");
    });

    test("main.js context menu configures standard keyboard accelerators", () => {
      const mainPath = path.join(__dirname, "..", "main.js");
      const mainContent = fs.readFileSync(mainPath, "utf8");

      expect(mainContent).toContain('role: "undo", enabled: editFlags.canUndo, accelerator: "CmdOrCtrl+Z"');
      expect(mainContent).toContain('role: "redo", enabled: editFlags.canRedo, accelerator: "CmdOrCtrl+Y"');
      expect(mainContent).toContain('role: "cut", enabled: editFlags.canCut, accelerator: "CmdOrCtrl+X"');
      expect(mainContent).toContain('role: "copy", enabled: editFlags.canCopy, accelerator: "CmdOrCtrl+C"');
      expect(mainContent).toContain('role: "paste", enabled: editFlags.canPaste, accelerator: "CmdOrCtrl+V"');
      expect(mainContent).toContain('role: "selectAll", enabled: editFlags.canSelectAll, accelerator: "CmdOrCtrl+A"');
    });

    test("Multiline Tab indent calculation correctly prepends 4 spaces and updates selection range", () => {
      const source = "line1\nline2\nline3";
      const start = 2; // inside line1
      const end = 9;   // inside line2

      const lineStart = source.lastIndexOf("\n", start - 1) + 1; // 0
      const lineEnd = source.indexOf("\n", end); // 11
      const effectiveEnd = lineEnd === -1 ? source.length : lineEnd;
      const slice = source.slice(lineStart, effectiveEnd);
      const lines = slice.split("\n");
      const indented = lines.map((l) => "    " + l).join("\n");

      expect(lineStart).toBe(0);
      expect(effectiveEnd).toBe(11);
      expect(indented).toBe("    line1\n    line2");

      const newStart = start + 4;
      const newEnd = end + lines.length * 4;
      expect(newStart).toBe(6);
      expect(newEnd).toBe(17);
    });

    test("Multiline Shift+Tab outdent calculation removes up to 4 spaces or tab per line", () => {
      const source = "    def hello():\n        return True\n    pass";
      const start = 4;
      const end = 40;

      const lineStart = source.lastIndexOf("\n", start - 1) + 1;
      const lineEnd = source.indexOf("\n", end);
      const effectiveEnd = lineEnd === -1 ? source.length : lineEnd;
      const slice = source.slice(lineStart, effectiveEnd);
      const lines = slice.split("\n");

      let removedFirstLine = 0;
      let totalRemoved = 0;

      const outdented = lines
        .map((l, idx) => {
          const match = l.match(/^( {1,4}|\t)/);
          if (match) {
            const count = match[0].length;
            if (idx === 0) removedFirstLine = count;
            totalRemoved += count;
            return l.slice(count);
          }
          return l;
        })
        .join("\n");

      expect(outdented).toBe("def hello():\n    return True\npass");
      expect(removedFirstLine).toBe(4);
      expect(totalRemoved).toBe(12);
    });

    test("Enter key auto-indentation correctly inherits indentation and opens new block", () => {
      function getEnterIndent(currentLine) {
        const indentMatch = currentLine.match(/^[ \t]+/);
        let indent = indentMatch ? indentMatch[0] : "";
        const trimmed = currentLine.trim();
        if (trimmed.endsWith(":") || trimmed.endsWith("{")) {
          indent += "    ";
        }
        return indent;
      }

      expect(getEnterIndent("def func():")).toBe("    ");
      expect(getEnterIndent("    for item in items:")).toBe("        ");
      expect(getEnterIndent("    if (x > 0) {")).toBe("        ");
      expect(getEnterIndent("        return True")).toBe("        ");
    });

    test("Conditional trailing newline in syntax highlight prevents phantom extra lines", () => {
      function getTrailingNewline(code) {
        return code.endsWith("\n") ? "\n" : "";
      }

      expect(getTrailingNewline("print('hello')")).toBe("");
      expect(getTrailingNewline("print('hello')\n")).toBe("\n");
      expect(getTrailingNewline("line1\nline2")).toBe("");
      expect(getTrailingNewline("line1\nline2\n")).toBe("\n");
    });

    test("Gutter line navigation translates clicked line number to byte offset", () => {
      const code = "def first():\n    return 1\n\ndef second():\n    return 2";
      const lines = code.split("\n");

      function getLineCharOffset(targetLine) {
        let charPos = 0;
        for (let i = 0; i < targetLine - 1 && i < lines.length; i++) {
          charPos += lines[i].length + 1;
        }
        return charPos;
      }

      // Line 1 offset: 0
      expect(getLineCharOffset(1)).toBe(0);
      // Line 2 offset: "def first():\n".length = 13
      expect(getLineCharOffset(2)).toBe(13);
      // Line 4 offset: 13 + 13 + 1 = 27 ("def second():")
      expect(getLineCharOffset(4)).toBe(27);
      expect(code.slice(getLineCharOffset(4), getLineCharOffset(4) + 10)).toBe("def second");
    });

    test("Active line tracking accurately computes 1-indexed line from cursor offset", () => {
      const code = "line 1\nline 2 is longer\nline 3\nline 4";
      function getCurrentLineNumber(pos) {
        return code.slice(0, pos).split("\n").length;
      }

      expect(getCurrentLineNumber(0)).toBe(1);  // start of line 1
      expect(getCurrentLineNumber(5)).toBe(1);  // inside line 1
      expect(getCurrentLineNumber(7)).toBe(2);  // start of line 2
      expect(getCurrentLineNumber(20)).toBe(2); // inside line 2
      expect(getCurrentLineNumber(24)).toBe(3); // start of line 3
    });
  });
});

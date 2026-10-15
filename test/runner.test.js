/**
 * Targeted Test Suite for Unified Runner Engine
 * Tests execution, timeout, security isolation, and error handling.
 */

const { executeSubmission } = require("../src/runner");

describe("Unified Code Execution Runner", () => {
  jest.setTimeout(25000);
  test("Executes valid Python code", async () => {
    const res = await executeSubmission({
      languageId: "python",
      sourceCode: "print('RESYNC_PY_SUCCESS')",
    });
    expect(res.success).toBe(true);
    expect(res.stdout).toContain("RESYNC_PY_SUCCESS");
    expect(res.exitCode).toBe(0);
  });

  test("Executes valid JavaScript code", async () => {
    const res = await executeSubmission({
      languageId: "javascript",
      sourceCode: "console.log('RESYNC_JS_SUCCESS');",
    });
    expect(res.success).toBe(true);
    expect(res.stdout).toContain("RESYNC_JS_SUCCESS");
    expect(res.exitCode).toBe(0);
  });

  test("Executes valid Java code", async () => {
    const javaCode = `
public class Solution {
    public static void main(String[] args) {
        System.out.println("RESYNC_JAVA_SUCCESS");
    }
}
`;
    const res = await executeSubmission({
      languageId: "java",
      sourceCode: javaCode,
    });
    if (!res.success) {
      console.log("JAVA RUNNER ERROR:", JSON.stringify(res, null, 2));
    }
    expect(res.success).toBe(true);
    expect(res.stdout).toContain("RESYNC_JAVA_SUCCESS");
    expect(res.exitCode).toBe(0);
  });

  test("Executes valid C code (C17)", async () => {
    const cCode = `
#include <stdio.h>
int main() {
    printf("RESYNC_C_SUCCESS\\n");
    return 0;
}
`;
    const res = await executeSubmission({
      languageId: "c",
      sourceCode: cCode,
    });
    if (res.error === "COMPILER_NOT_FOUND") {
      expect(res.success).toBe(false);
      expect(res.stderr).toContain("C compiler (gcc) not found");
    } else {
      expect(res.success).toBe(true);
      expect(res.stdout).toContain("RESYNC_C_SUCCESS");
      expect(res.exitCode).toBe(0);
    }
  });

  test("Executes valid C++ code (C++17)", async () => {
    const cppCode = `
#include <iostream>
int main() {
    std::cout << "RESYNC_CPP_SUCCESS" << std::endl;
    return 0;
}
`;
    const res = await executeSubmission({
      languageId: "cpp",
      sourceCode: cppCode,
    });
    if (res.error === "COMPILER_NOT_FOUND") {
      expect(res.success).toBe(false);
      expect(res.stderr).toContain("C++ compiler (g++) not found");
    } else {
      expect(res.success).toBe(true);
      expect(res.stdout).toContain("RESYNC_CPP_SUCCESS");
      expect(res.exitCode).toBe(0);
    }
  });

  test("Handles Python syntax error gracefully", async () => {
    const res = await executeSubmission({
      languageId: "python",
      sourceCode: "def invalid_syntax(:",
    });
    expect(res.success).toBe(false);
    expect(res.stderr).toContain("SyntaxError");
    expect(res.exitCode).not.toBe(0);
  });

  test("Enforces wall-clock timeout on infinite loop", async () => {
    const res = await executeSubmission({
      languageId: "python",
      sourceCode: "while True:\n    pass",
      timeoutMs: 1500,
    });
    expect(res.success).toBe(false);
    expect(res.timedOut).toBe(true);
    expect(res.error).toBe("TIME_LIMIT_EXCEEDED");
  });

  test("Verifies secret isolation: child process environment does NOT contain backend secrets", async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "super-secret-service-role-token";
    process.env.RAZORPAY_KEY_SECRET = "super-secret-razorpay-token";

    const res = await executeSubmission({
      languageId: "javascript",
      sourceCode: `
        const hasServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY !== undefined;
        const hasRazorpayKey = process.env.RAZORPAY_KEY_SECRET !== undefined;
        console.log(JSON.stringify({ hasServiceKey, hasRazorpayKey }));
      `,
    });

    expect(res.success).toBe(true);
    const parsed = JSON.parse(res.stdout.trim());
    expect(parsed.hasServiceKey).toBe(false);
    expect(parsed.hasRazorpayKey).toBe(false);
  });
});

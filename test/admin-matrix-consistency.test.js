/**
 * Re-Sync Admin Security Matrix Verifiability & Consistency Test (F-13)
 * Parses docs/admin/ADMIN_SECURITY_MATRIX.md, extracts every referenced file :: "test name",
 * verifies that the file exists and that the test name is found verbatim in that file.
 * Fails if any row says VERIFIED-BY-TEST without a resolvable test reference.
 * Validates T0 (Critical Key Custody / Deployment Topology) is present as BLOCKED.
 */

const fs = require("fs");
const path = require("path");

describe("ADMIN_SECURITY_MATRIX.md Verifiability & Reference Integrity (F-13)", () => {
  const matrixPath = path.join(__dirname, "..", "docs", "admin", "ADMIN_SECURITY_MATRIX.md");
  let matrixContent = "";
  const parsedRows = [];

  beforeAll(() => {
    expect(fs.existsSync(matrixPath)).toBe(true);
    matrixContent = fs.readFileSync(matrixPath, "utf8");

    // Extract table rows from matrix
    const lines = matrixContent.split("\n");
    let inTable = false;

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("| # | Threat |")) {
        inTable = true;
        return;
      }
      if (inTable) {
        if (!trimmed.startsWith("|") || trimmed.startsWith("|---")) {
          return;
        }
        if (trimmed === "" || trimmed.startsWith("---")) {
          inTable = false;
          return;
        }

        const cols = trimmed
          .split("|")
          .map((c) => c.trim())
          .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);

        if (cols.length >= 10) {
          parsedRows.push({
            id: cols[0].replace(/\*\*/g, ""),
            threat: cols[1],
            component: cols[2],
            scenario: cols[3],
            control: cols[4],
            evidence: cols[5],
            failBehavior: cols[6],
            residualRisk: cols[7],
            evidenceType: cols[8],
            status: cols[9].replace(/\*\*/g, ""),
          });
        }
      }
    });
  });

  test("Matrix contains all required threat IDs: T0 through T22 (23 total rows)", () => {
    expect(parsedRows.length).toBe(23);
    const expectedIds = ["T0", ...Array.from({ length: 22 }, (_, i) => `T${i + 1}`)];
    const discoveredIds = parsedRows.map((r) => r.id);
    expect(discoveredIds).toEqual(expectedIds);
  });

  test("T0 (Key Custody / Deployment Topology) is explicitly marked as BLOCKED with Evidence type NONE", () => {
    const t0 = parsedRows.find((r) => r.id === "T0");
    expect(t0).toBeDefined();
    expect(t0.evidenceType).toBe("NONE");
    expect(t0.status).toBe("BLOCKED");
    expect(t0.residualRisk).toMatch(/critical/i);
  });

  test("Every VERIFIED-BY-TEST row has a resolvable file and verbatim test name reference", () => {
    const verifiedRows = parsedRows.filter((r) => r.status === "VERIFIED-BY-TEST");
    expect(verifiedRows.length).toBe(22); // T1 through T22

    verifiedRows.forEach((row) => {
      expect(row.evidenceType).toBe("TEST");

      // Strip surrounding backticks if present: `filePath :: "testName"`
      const cleanEvidence = row.evidence.replace(/^`|`$/g, "").trim();
      const match = cleanEvidence.match(/^(.+?)\s*::\s*"([^"]+)"$/);
      expect(match).not.toBeNull();
      const [, relativePath, testName] = match;

      const targetFilePath = path.join(__dirname, "..", relativePath.trim());
      expect(fs.existsSync(targetFilePath)).toBe(true);

      const fileContent = fs.readFileSync(targetFilePath, "utf8");
      const testExists = fileContent.includes(testName);

      if (!testExists) {
        throw new Error(
          `Matrix row ${row.id} references test "${testName}" in ${relativePath}, but the test was not found in the file.`
        );
      }
      expect(testExists).toBe(true);
    });
  });

  test("Matrix does not claim universal automated verification without proof", () => {
    expect(matrixContent).not.toMatch(/all\s+22\s+threat\s+scenarios\s+are\s+backed\s+by\s+automated\s+tests/i);
    expect(matrixContent).toMatch(/Total Admin Test Count:\*{0,2}\s+157 passing tests/i);
  });
});

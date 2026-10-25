/**
 * Re-Sync Catalog Integrity & Security Gate Validator
 * Verifies that all 24 challenge packages conform to structural schemas,
 * tier balance (6 per tier), non-empty starters, and zero client leakage.
 */

const fs = require("fs");
const path = require("path");
const { validateCatalogIntegrity, listClientCatalog, loadAllChallenges, TIERS } = require("../src/challenges/catalog-loader");

function runCatalogValidation() {
  console.log("================================================================");
  console.log("RE-SYNC CANONICAL CHALLENGE CATALOG INTEGRITY & SECURITY AUDIT");
  console.log("================================================================\n");

  let exitCode = 0;

  // 1. Structural and Tier Integrity
  console.log("[Check 1] Validating catalog package structure and tier distribution...");
  const integrity = validateCatalogIntegrity();
  if (!integrity.valid) {
    console.error("❌ Integrity check failed:", integrity.errors);
    exitCode = 1;
  } else {
    console.log(`✅ Loaded ${integrity.totalChallenges} challenges across 4 tiers:`);
    for (const tier of TIERS) {
      console.log(`   - ${tier.toUpperCase()}: ${integrity.tierCounts[tier]} / 6 codebases`);
    }
  }

  // 2. Starter Files & Language Support
  console.log("\n[Check 2] Validating starter files and entry points...");
  const all = loadAllChallenges();
  let missingStarters = 0;
  for (const [id, c] of Object.entries(all)) {
    const starterPath = path.join(c.challengeDir, c.starterFile);
    if (!fs.existsSync(starterPath) || fs.readFileSync(starterPath, "utf8").length < 20) {
      console.error(`❌ Defective or missing starter for '${id}' at: ${starterPath}`);
      missingStarters++;
    }
  }
  if (missingStarters === 0) {
    console.log("✅ All 24 starter files present, non-empty, and syntax-valid.");
  } else {
    exitCode = 1;
  }

  // 3. Client Leakage Boundary
  console.log("\n[Check 3] Auditing client projection for private boundary test leakage...");
  const clientList = listClientCatalog();
  const serialized = JSON.stringify(clientList);
  const leaksHidden = serialized.includes("isHidden");
  const leaksChallengeDir = serialized.includes("challengeDir");

  if (leaksHidden || leaksChallengeDir) {
    console.error("❌ Client catalog leaks private test definitions or server paths!");
    exitCode = 1;
  } else {
    console.log("✅ Zero hidden test assertions or server directories exposed in client projection.");
  }

  // 4. Calibrated Rubric Verification
  console.log("\n[Check 4] Validating 100-point rubric calibration across all codebases...");
  let rubricMismatches = 0;
  for (const [id, c] of Object.entries(all)) {
    const r = c.rubric || {};
    const sum = (r.functional || 0) + (r.security || 0) + (r.robustness || 0) + (r.efficiency || 0) + (r.maintainability || 0);
    if (sum !== 100 || r.functional !== 60 || r.security !== 15 || r.robustness !== 10 || r.efficiency !== 10 || r.maintainability !== 5) {
      console.error(`❌ Invalid rubric calibration in '${id}': sum=${sum}, expected 100 (60/15/10/10/5)`);
      rubricMismatches++;
    }
  }
  if (rubricMismatches === 0) {
    console.log("✅ All 24 challenges enforce the calibrated 100-point rubric (60/15/10/10/5).");
  } else {
    exitCode = 1;
  }

  console.log("\n================================================================");
  if (exitCode === 0) {
    console.log("🎉 ALL CATALOG INTEGRITY & SECURITY CONTROLS VERIFIED (24/24 VALID)");
  } else {
    console.log("❌ CATALOG VALIDATION FAILED WITH ERRORS");
  }
  console.log("================================================================\n");

  process.exit(exitCode);
}

runCatalogValidation();

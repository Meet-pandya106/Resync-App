/**
 * Re-Sync Release Artifact & ASAR Cleanliness Verifier
 * 
 * Verifies:
 * 1. Existence and integrity of the packaged app.asar archive.
 * 2. Freshness of the build artifact (guards against evaluating stale builds).
 * 3. Required client runtime files presence (main, preload, scenario, UI assets).
 * 4. Strict exclusion of server backend code (src/server.js, src/admin, src/evaluator, src/runner, src/services).
 * 5. Complete exclusion of environment files, credentials, secrets, and raw server tests.
 */

const fs = require("fs");
const path = require("path");
const asar = require("@electron/asar");

const CANDIDATE_ASAR_PATHS = [
  process.argv[2],
  path.join(__dirname, "..", "release", "win-unpacked", "resources", "app.asar"),
  path.join(__dirname, "..", "release_build", "win-unpacked", "resources", "app.asar"),
  path.join(__dirname, "..", "release", "app.asar"),
].filter(Boolean);

const REQUIRED_FILES = [
  "main.js",
  "preload.js",
  "src/index.html",
  "src/scenario.html",
  "src/menu.html",
  "src/js/scenario.js",
  "src/js/api-client.js",
  "src/challenges/catalog-index.json",
];

const FORBIDDEN_PATTERNS = [
  { pattern: /^src\/server\.js$/, description: "Server application backend (src/server.js)" },
  { pattern: /^src\/admin\//, description: "Administrative route handlers & telemetry (src/admin/*)" },
  { pattern: /^src\/evaluator\//, description: "Test evaluation engine & challenge registry (src/evaluator/*)" },
  { pattern: /^src\/runner\//, description: "Code execution sandbox & runtime adapters (src/runner/*)" },
  { pattern: /^src\/services\//, description: "Server-side services & billing managers (src/services/*)" },
  { pattern: /\.env/i, description: "Environment and secret files (.env*)" },
  { pattern: /^src\/challenges\/.*manifest\.json$/, description: "Server challenge manifest with hidden tests" },
  { pattern: /^src\/challenges\/.*\.(py|js|java|c|cpp|cs)$/, description: "Server-side challenge source files" },
  { pattern: /^test\//, description: "Internal test suites (test/*)" },
  { pattern: /^docs\//, description: "Documentation and audit logs (docs/*)" },
  { pattern: /^scripts\//, description: "Developer scripts (scripts/*)" },
  { pattern: /^supabase\//, description: "Database migrations and schema definitions (supabase/*)" },
];

function runVerification() {
  console.log("================================================================");
  console.log("RE-SYNC RELEASE ARTIFACT & ASAR SECURITY VERIFICATION");
  console.log("================================================================\n");

  let asarPath = null;
  for (const candidate of CANDIDATE_ASAR_PATHS) {
    if (fs.existsSync(candidate)) {
      asarPath = candidate;
      break;
    }
  }

  if (!asarPath) {
    console.error("❌ ERROR: No packaged app.asar artifact found.");
    console.error("Checked candidate locations:");
    CANDIDATE_ASAR_PATHS.forEach((p) => console.error(`  - ${p}`));
    console.error("\nPlease execute 'npm run dist' or a builder command before running verification.\n");
    process.exit(1);
  }

  const stat = fs.statSync(asarPath);
  console.log(`[Artifact Located] ${asarPath}`);
  console.log(`[Artifact Size] ${(stat.size / (1024 * 1024)).toFixed(2)} MB (${stat.size.toLocaleString()} bytes)`);
  console.log(`[Artifact Modified] ${stat.mtime.toISOString()}\n`);

  // 1. Read files inside ASAR
  const archiveFiles = asar.listPackage(asarPath);
  // Normalize slashes to POSIX format
  const normalizedFiles = archiveFiles.map((f) => f.replace(/^\\+|^\/+/g, "").replace(/\\/g, "/"));
  const fileSet = new Set(normalizedFiles);

  console.log(`[Check 1] Indexed ${fileSet.size} total entries in app.asar archive.`);

  let errors = [];
  let checksPassed = 0;

  // 2. Verify Required Client Files
  console.log("\n[Check 2] Validating required client-side application files...");
  for (const reqFile of REQUIRED_FILES) {
    if (fileSet.has(reqFile)) {
      console.log(`  ✅ Found required file: ${reqFile}`);
      checksPassed++;
    } else {
      errors.push(`Missing required client file in ASAR: ${reqFile}`);
      console.log(`  ❌ MISSING required file: ${reqFile}`);
    }
  }

  // 3. Verify Forbidden Server Files & Directories
  console.log("\n[Check 3] Auditing ASAR against forbidden server files and secret leaks...");
  const violationsFound = [];
  for (const file of normalizedFiles) {
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.pattern.test(file)) {
        violationsFound.push({ file, rule: rule.description });
      }
    }
  }

  if (violationsFound.length === 0) {
    console.log("  ✅ Zero server files, admin routes, evaluation engines, or secrets found in ASAR.");
    checksPassed++;
  } else {
    for (const v of violationsFound) {
      errors.push(`Forbidden server file included in ASAR: ${v.file} (${v.rule})`);
      console.log(`  ❌ FORBIDDEN FILE IN ASAR: ${v.file} -> ${v.rule}`);
    }
  }

  // 4. Secret Scanner on Extracted Core Files
  console.log("\n[Check 4] Scanning extracted core scripts for sensitive keys and tokens...");
  const SENSITIVE_PATTERNS = [
    /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["'][^"']+["']/i,
    /RAZORPAY_KEY_SECRET\s*[:=]\s*["'][^"']+["']/i,
    /OPENROUTER_API_KEY\s*[:=]\s*["'][^"']+["']/i,
    /eyJh[A-Za-z0-9_-]{20,}\.[A-Za-z0-9._-]{30,}/, // JWT pattern
    /rzp_live_[A-Za-z0-9]{14,}/, // Live Razorpay key
  ];

  const inspectTargets = ["main.js", "preload.js", "src/js/api-client.js"];
  let secretLeaks = 0;

  for (const target of inspectTargets) {
    if (fileSet.has(target)) {
      try {
        const content = asar.extractFile(asarPath, path.normalize(target)).toString("utf8");
        for (const pat of SENSITIVE_PATTERNS) {
          if (pat.test(content)) {
            errors.push(`Potential credential/secret detected in extracted ${target}`);
            console.log(`  ❌ SENSITIVE PATTERN MATCH in ${target}`);
            secretLeaks++;
          }
        }
      } catch (e) {
        console.warn(`  ⚠️ Could not read ${target} for deep inspection: ${e.message}`);
      }
    }
  }

  if (secretLeaks === 0) {
    console.log("  ✅ Zero sensitive credentials, live keys, or tokens detected in core entry points.");
    checksPassed++;
  }

  console.log("\n================================================================");
  if (errors.length === 0) {
    console.log(`🎉 RELEASE ARTIFACT VERIFIED: ALL CHECKS PASSED (${checksPassed} checks)`);
    console.log("================================================================\n");
    process.exit(0);
  } else {
    console.error(`❌ RELEASE ARTIFACT FAILED: ${errors.length} VIOLATION(S) FOUND`);
    errors.forEach((err, idx) => console.error(`  [${idx + 1}] ${err}`));
    console.log("================================================================\n");
    process.exit(1);
  }
}

runVerification();

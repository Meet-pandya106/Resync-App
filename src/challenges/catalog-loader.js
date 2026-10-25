/**
 * Re-Sync Canonical Challenge Catalog Loader
 * Responsible for recursive ingestion, path-safety verification, schema validation,
 * and safe client-facing projection of challenge codebases.
 */

const fs = require("fs");
const path = require("path");

const CHALLENGES_ROOT = __dirname;
const TIERS = ["beginner", "intermediate", "advanced", "expert"];

let _catalogCache = null;

/**
 * Validates a manifest object against basic structural and security constraints.
 */
function validateManifest(manifest, dirPath) {
  const errors = [];

  const requiredFields = [
    "schemaVersion",
    "challengeId",
    "contentVersion",
    "title",
    "difficulty",
    "difficultyRating",
    "summary",
    "domainTags",
    "supportedLanguages",
    "entryPoint",
    "starterFile",
    "taskStatement",
    "learningObjectives",
    "requirements",
    "hints",
    "rubric",
    "baseExploitRate",
    "tests",
  ];

  for (const field of requiredFields) {
    if (manifest[field] === undefined || manifest[field] === null) {
      errors.push(`Missing required field '${field}'`);
    }
  }

  if (manifest.difficulty && !TIERS.includes(manifest.difficulty)) {
    errors.push(`Invalid difficulty '${manifest.difficulty}'. Expected one of: ${TIERS.join(", ")}`);
  }

  // Path safety: starterFile must not escape directory
  if (manifest.starterFile) {
    const normalized = path.normalize(manifest.starterFile);
    if (normalized.startsWith("..") || path.isAbsolute(normalized)) {
      errors.push(`Path traversal detected in starterFile: '${manifest.starterFile}'`);
    } else {
      const fullPath = path.join(dirPath, normalized);
      if (!fs.existsSync(fullPath)) {
        errors.push(`starterFile '${manifest.starterFile}' does not exist at '${fullPath}'`);
      }
    }
  }

  // Multi-node validation: check that each node file exists, does not traverse, and dependencies resolve
  if (manifest.nodes && Array.isArray(manifest.nodes)) {
    const nodeIds = new Set(manifest.nodes.map((n) => n.id));
    for (const node of manifest.nodes) {
      if (!node.id || !node.file) {
        errors.push(`Node missing 'id' or 'file' in '${manifest.challengeId}'`);
        continue;
      }
      const normalized = path.normalize(node.file);
      if (normalized.startsWith("..") || path.isAbsolute(normalized)) {
        errors.push(`Path traversal detected in node file: '${node.file}'`);
      } else {
        const fullPath = path.join(dirPath, normalized);
        if (!fs.existsSync(fullPath)) {
          errors.push(`Node file '${node.file}' does not exist at '${fullPath}'`);
        }
      }
      if (node.dependencies && Array.isArray(node.dependencies)) {
        for (const dep of node.dependencies) {
          if (!nodeIds.has(dep)) {
            errors.push(`Dangling dependency '${dep}' in node '${node.id}' of '${manifest.challengeId}'`);
          }
        }
      }
    }
  }

  if (manifest.tests && Array.isArray(manifest.tests)) {
    if (manifest.tests.length < 3) {
      errors.push(`Challenge has only ${manifest.tests.length} tests; minimum is 3.`);
    }
    const hasPublic = manifest.tests.some((t) => !t.isHidden);
    const hasHidden = manifest.tests.some((t) => t.isHidden);
    if (!hasPublic) errors.push("Challenge must include at least one visible test.");
    if (!hasHidden) errors.push("Challenge must include at least one hidden boundary test.");
  } else {
    errors.push("Missing or non-array 'tests' definition.");
  }

  return errors;
}

/**
 * Loads all challenges from the file system.
 */
function loadAllChallenges(forceReload = false) {
  if (_catalogCache && !forceReload) {
    return _catalogCache;
  }

  const catalog = {};

  for (const tier of TIERS) {
    const tierDir = path.join(CHALLENGES_ROOT, tier);
    if (!fs.existsSync(tierDir)) continue;

    const entries = fs.readdirSync(tierDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const challengeDir = path.join(tierDir, entry.name);
      const manifestPath = path.join(challengeDir, "manifest.json");

      if (!fs.existsSync(manifestPath)) continue;

      try {
        const raw = fs.readFileSync(manifestPath, "utf8");
        const manifest = JSON.parse(raw);

        const errors = validateManifest(manifest, challengeDir);
        if (errors.length > 0) {
          console.warn(`[CATALOG WARNING] Invalid challenge at ${challengeDir}:`, errors.join("; "));
          continue;
        }

        // Read starter file content
        const starterPath = path.join(challengeDir, manifest.starterFile);
        const starterCode = fs.readFileSync(starterPath, "utf8");

        // Read all nodes if present
        const nodeCodes = {};
        const nodes = (manifest.nodes || []).map((node) => {
          const nodePath = path.join(challengeDir, node.file);
          const code = fs.existsSync(nodePath) ? fs.readFileSync(nodePath, "utf8") : "";
          nodeCodes[node.id] = code;
          return {
            ...node,
            starterCode: code,
          };
        });

        catalog[manifest.challengeId] = {
          ...manifest,
          starterCode,
          nodes: nodes.length > 0 ? nodes : undefined,
          nodeCodes,
          challengeDir,
        };
      } catch (err) {
        console.error(`[CATALOG ERROR] Failed loading ${manifestPath}:`, err.message);
      }
    }
  }

  _catalogCache = catalog;
  return catalog;
}

/**
 * Returns a sanitized catalog projection for the client UI.
 * Strips hidden tests and reference assets.
 */
function listClientCatalog() {
  const all = loadAllChallenges();
  return Object.values(all).map((c) => ({
    challengeId: c.challengeId,
    title: c.title,
    subtitle: c.subtitle || c.summary,
    tagline: c.subtitle || c.summary || (c.domainTags || []).join(" · "),
    difficulty: c.difficulty,
    difficultyRating: c.difficultyRating,
    estimatedEffort: c.estimatedEffort || "~30m",
    summary: c.summary,
    domainTags: c.domainTags,
    supportedLanguages: c.supportedLanguages,
    entryPoint: c.entryPoint,
    starterFile: c.starterFile,
    starterCode: c.starterCode,
    nodes: (c.nodes || [
      {
        id: "main",
        name: "Main Implementation",
        role: "entrypoint",
        file: c.starterFile,
        entryPoint: c.entryPoint,
        dependencies: [],
        starterCode: c.starterCode,
      },
    ]).map((n) => ({
      id: n.id,
      name: n.name,
      role: n.role,
      file: n.file,
      entryPoint: n.entryPoint,
      description: n.description,
      dependencies: n.dependencies || [],
      starterCode: n.starterCode || c.nodeCodes?.[n.id] || "",
    })),
    taskStatement: c.taskStatement,
    learningObjectives: c.learningObjectives,
    requirements: c.requirements,
    hints: c.hints,
    baseExploitRate: c.baseExploitRate,
    publicTests: (c.tests || [])
      .filter((t) => !t.isHidden)
      .map((t, idx) => ({
        index: idx + 1,
        name: t.name,
        inputs: t.inputs,
        expected: t.expected,
      })),
  }));
}

function getChallenge(challengeId) {
  const all = loadAllChallenges();
  return all[challengeId] || null;
}

/**
 * Validates full catalog integrity across all 4 tiers.
 */
function validateCatalogIntegrity() {
  const all = loadAllChallenges(true);
  const errors = [];
  const tierCounts = { beginner: 0, intermediate: 0, advanced: 0, expert: 0 };

  for (const [id, c] of Object.entries(all)) {
    if (tierCounts[c.difficulty] !== undefined) {
      tierCounts[c.difficulty]++;
    } else {
      errors.push(`Unknown difficulty tier '${c.difficulty}' in challenge ${id}`);
    }
  }

  for (const tier of TIERS) {
    if (tierCounts[tier] !== 6) {
      errors.push(`Tier '${tier}' expected exactly 6 challenges, found ${tierCounts[tier]}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    tierCounts,
    totalChallenges: Object.keys(all).length,
  };
}

module.exports = {
  loadAllChallenges,
  listClientCatalog,
  getChallenge,
  validateCatalogIntegrity,
  TIERS,
};

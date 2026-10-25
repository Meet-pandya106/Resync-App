---
name: brag
description: >-
  Analyzes project git history, automated test suites, architecture, security audits,
  and engineering achievements to generate or update a comprehensive, presentation-ready
  Brag Document (brag sheet). Use when the user asks to brag, summarize accomplishments,
  prepare capstone viva presentation materials, or build technical resume highlights.
---

# Brag Document & Accomplishment Tracking Skill

This skill guides the automated extraction, synthesis, and documentation of all major engineering achievements, architectural innovations, and security remediations across the Re-Sync platform.

---

## 1. Purpose & Core Workflows

A **Brag Document** serves three vital engineering functions:
1. **Academic Capstone Viva Defense:** Provides concrete evidence, test statistics, and architectural depth for university faculty and external examiners.
2. **Career & Resume Showcase:** Translates technical code into high-impact metrics (e.g. 545 passing tests, zero-dependency TLS SMTP, ephemeral sandbox isolation).
3. **Historical Audit & Attribution:** Records technical milestones, problem-solving journeys, and security hardening decisions.

---

## 2. Information Extraction Runbook

When invoked to create or update a brag document:

### Step 1: Collect Verification & Test Facts
Execute the project verification commands to capture verifiable numbers:
```powershell
# 1. Total test baseline count
npm test -- --runInBand

# 2. Challenge catalog distribution (24 challenges across 4 tiers)
npm run verify:catalog

# 3. ASAR release cleanliness & secret exclusion audit
npm run verify:release
```

### Step 2: Audit Git Commits & Milestones
Inspect recent git commits to capture the timeline of features and fixes:
```powershell
git log -n 20 --oneline
```

### Step 3: Identify Technical Differentiators
Categorize accomplishments into the core architectural pillars:
- **Distributed Simulation & Ephemeral Sandbox:** Local child-process isolation, 5000ms tree kill, environment variable scrubbing, 64KB limits.
- **Security & Forensic Governance:** Analysis and remediation of `SEC-001` through `SEC-005`, AAL2 TOTP multi-factor authentication, HMAC-SHA256 timing-safe payment state machine.
- **Zero-Dependency Native TLS SMTP Engine:** Port 465 direct SMTPS client using Node.js built-in `tls` socket module (eliminating external npm dependencies).
- **Dynamic Client-Side Tunneling:** In-app backend connection modal with Localtunnel bypass headers and persistent localStorage configuration.
- **Desktop Packaging & Release Automation:** Automated GitHub Actions release pipeline for Windows x64 NSIS installers.

---

## 3. Standard Brag Document Template

When generating the output document, use the template in:
[`templates/BRAG_SHEET_TEMPLATE.md`](./templates/BRAG_SHEET_TEMPLATE.md)

Outputs should be written to:
`docs/academic/PROJECT_BRAG_SHEET.md`

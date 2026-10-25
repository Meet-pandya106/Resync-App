# Changelog — Re-Sync

All notable changes to the Re-Sync platform are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Planned Commercial Hardening
- Containerized runner sandbox integration (Docker / gVisor) to replace local OS child-process execution.
- Upgrade Electron desktop shell to active stable release line (Electron v45.x) with `@electron/fuses` integrity validation.
- Formal source code patches for open baseline findings SEC-001 (strict email verification) and SEC-002 (positive order ownership).
- Dynamic verification of PostgreSQL Row Level Security (RLS) on live Supabase cloud instances.

---

## [1.0.0-capstone] — 2026-10-23

### Current Operational Baseline (Git Commit: `a02c1f9a3d2a5ac737c230e39716cb866225a607`)

### Added
- **Full Comprehensive Documentation Reset:** Completely rebuilt all project documentation from verified source code and test execution evidence.
- **Forensic Security Assessment Report:** Canonically finalized `docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md` with reconciled CVSS v3.1 scores, dependency reachability analysis, and provisional ratings (Security: 7.9/10, Reliability: 8.8/10, Composite: 8.1/10).
- **Dedicated Security Test Suite:** Implemented `test/pentagi-assessment.test.js` containing 16 automated tests adapting PentAGI's 5-specialist analytical lenses (Searcher, Developer, Adviser, Maintenance, Memorist).
- **Administrative Governance Framework:** Integrated `src/admin/` with ring-buffer telemetry, operational error logs, pagination sanitization, and dual-layer guards (`standardGuard` requiring AAL2 TOTP MFA and `sensitiveMutationGuard` requiring recent 600s re-authentication).
- **Calibrated 100-Point Evaluation Engine:** Multi-modal grading rubric (60% functional, 15% performance, 10% memory, 10% code quality, 5% complexity) across 24 canonical challenges.
- **Release Packaging Verification:** Added `scripts/verify-release-artifact.js` auditing `release/win-unpacked/resources/app.asar` against secret leakage and backend code inclusion.

### Changed
- **Pricing Catalog Uniformity:** Standardized commercial tier pricing to ₹999 (99,900 paise) across all challenge catalogs, API routes, and database schemas.
- **Local Sandbox Hardening:** Scrubbed parent process environment variables (`getStrippedEnvironment()`), enforced 64KB code size limits, and implemented 5,000ms hard timeout with process-tree termination.

### Fixed
- **Webhook Raw Body Buffer Handling:** Configured raw body capture in Express for Razorpay webhook endpoints prior to JSON parsing, enabling timing-safe HMAC-SHA256 verification.
- **Dynamic Port Selection:** Enhanced `main.js` to dynamically scan ports 3000–3050 if default port 3000 is occupied, preventing startup crashes.

### Security Baseline Disclosures
- Five confirmed security findings (`SEC-001` through `SEC-005`) remain open on this baseline commit. Proposed code remediations are documented in `docs/reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md`.

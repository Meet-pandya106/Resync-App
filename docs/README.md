# Re-Sync Master Documentation Index

Welcome to the authoritative documentation suite for **Re-Sync**, an educational desktop software engineering simulation platform developed as a Bachelor of Computer Applications (BCA) capstone project at RK University.

This documentation suite has been engineered from the ground up from verified repository evidence, concrete test execution logs, and physical code inspection to support software development, academic review, viva examination, and security auditing.

---

## Documentation Navigation Matrix

| Category | Document | Primary Purpose | Intended Audience | Evidence Status |
| :--- | :--- | :--- | :--- | :--- |
| **Root** | [`../README.md`](../README.md) | Project overview, setup, running, and test commands | All Users / Examiners | Verified Implementation |
| **Root** | [`../AGENTS.md`](../AGENTS.md) | Agent working rules, architectural invariants, security governance | AI Agents / Developers | Mandatory Governance |
| **Root** | [`../CHANGELOG.md`](../CHANGELOG.md) | Historical changes and release notes from baseline commit | Developers / Reviewers | Verified Git Baseline |
| **Architecture** | [`architecture/SYSTEM_ARCHITECTURE.md`](architecture/SYSTEM_ARCHITECTURE.md) | Complete component architecture, layers, and 5 Mermaid flows | Architects / Developers | Verified Implementation |
| **Architecture** | [`architecture/SECURITY_AND_TRUST_BOUNDARIES.md`](architecture/SECURITY_AND_TRUST_BOUNDARIES.md) | Privilege models, MFA gates, process sandboxing, threat model | Security Reviewers / Examiners | Verified Boundaries |
| **Architecture** | [`architecture/DATA_MODEL_AND_SUPABASE.md`](architecture/DATA_MODEL_AND_SUPABASE.md) | Database schema, foreign keys, constraints, RLS declarations | Database Engineers / Reviewers | Verified SQL Migrations |
| **Architecture** | [`architecture/API_AND_INTEGRATIONS.md`](architecture/API_AND_INTEGRATIONS.md) | HTTP route reference, schemas, headers, rate limits, IPC channels | API Consumers / Reviewers | Verified Source Code |
| **Development** | [`development/DEVELOPMENT_SETUP.md`](development/DEVELOPMENT_SETUP.md) | Local development environment setup, compiler tools, workflows | Contributors / Evaluators | Verified Setup Guide |
| **Development** | [`development/CONFIGURATION_REFERENCE.md`](development/CONFIGURATION_REFERENCE.md) | Environment variable reference, defaults, usage lifecycle | DevOps / Developers | Verified Environment Keys |
| **Testing** | [`testing/TEST_STRATEGY.md`](testing/TEST_STRATEGY.md) | QA methodology, persona model, mocking boundaries, exit criteria | QA Engineers / Examiners | Verified QA Strategy |
| **Testing** | [`testing/TEST_CATALOG.md`](testing/TEST_CATALOG.md) | Complete inventory of all 28 automated test suites | Developers / QA Auditors | Verified 28 Test Suites |
| **Testing** | [`testing/TEST_EXECUTION_AND_EVIDENCE.md`](testing/TEST_EXECUTION_AND_EVIDENCE.md) | Concrete execution records (545 passing tests, ASAR audits) | University Examiners / Viva | Live Verified Terminal Logs |
| **Testing** | [`testing/SECURITY_TEST_CASES_AND_LIMITATIONS.md`](testing/SECURITY_TEST_CASES_AND_LIMITATIONS.md) | In-depth breakdown of PentAGI security test suite (16 tests) | Security Analysts / Examiners | Verified Reproduction Tests |
| **Security** | [`reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md`](reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md) | Canonical forensic security audit report & final quality ratings | Security Auditors / Evaluators | Accepted Canonical Report |
| **Security** | [`reports/SECURITY_AUDIT_EVIDENCE_INDEX.md`](reports/SECURITY_AUDIT_EVIDENCE_INDEX.md) | Cross-reference index linking findings SEC-001–005 to code | Security Reviewers / Viva | Verified Evidence Locator |
| **Operations** | [`operations/BUILD_AND_RELEASE_GUIDE.md`](operations/BUILD_AND_RELEASE_GUIDE.md) | Packaging pipeline, electron-builder config, ASAR verification | Build Engineers / Reviewers | Verified Packaging Pipeline |
| **Operations** | [`operations/TROUBLESHOOTING.md`](operations/TROUBLESHOOTING.md) | Diagnostic runbook for port conflicts, auth, and test failures | Developers / Users | Verified Failure Modes |
| **Academic** | [`academic/PROJECT_DOCUMENTATION_SOURCE.md`](academic/PROJECT_DOCUMENTATION_SOURCE.md) | Comprehensive 23-section technical source document for BCA report | RK University BCA Faculty | Complete Academic Source |

---

## How to Use This Documentation

- **For University Examiners & Viva Preparation:**  
  Start with the [**Project Documentation Source**](academic/PROJECT_DOCUMENTATION_SOURCE.md) for complete academic specifications, followed by [**Test Execution & Evidence**](testing/TEST_EXECUTION_AND_EVIDENCE.md) and the [**Forensic Security Assessment Report**](reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md) for concrete proof of execution.

- **For New Developers & Contributors:**  
  Start with the root [**README.md**](../README.md), followed by the [**Development Setup Guide**](development/DEVELOPMENT_SETUP.md) and [**System Architecture**](architecture/SYSTEM_ARCHITECTURE.md). Review [**AGENTS.md**](../AGENTS.md) before making code modifications.

- **For Security Auditors:**  
  Inspect the [**Forensic Security Assessment Report**](reports/RE_SYNC_FORENSIC_SECURITY_ASSESSMENT_AND_RATING.md), [**Security & Trust Boundaries**](architecture/SECURITY_AND_TRUST_BOUNDARIES.md), and [**Security Test Cases & Limitations**](testing/SECURITY_TEST_CASES_AND_LIMITATIONS.md).

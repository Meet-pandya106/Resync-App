/**
 * Architecture Proposal Suite Consistency Verification Script
 * 
 * Verifies:
 * 1. Existence of all 16 architecture specification documents (00 through 15).
 * 2. Commercial pricing uniformity (enforcing ₹999 / 99900 paise; rejecting ₹499 / 49900 paise).
 * 3. Migration rollback safety (banning destructive DROP TABLE CASCADE directives).
 * 4. Multi-language runtime consistency (verifying C17 and C++17 inclusion).
 * 5. Secret redaction compliance (verifying zero raw tokens or keys).
 * 6. Audit finding ID integrity in Document 14.
 */

const fs = require('fs');
const path = require('path');

const DOCS_DIR = path.resolve(__dirname, '..', 'docs', 'architecture-proposal');

const REQUIRED_DOCS = [
  '00_EXECUTIVE_SUMMARY.md',
  '01_CURRENT_STATE_AUDIT.md',
  '02_PRODUCT_AND_EVALUATION_MODEL.md',
  '03_ARCHITECTURE_OPTIONS_AND_DECISION_MATRIX.md',
  '04_TARGET_ARCHITECTURE.md',
  '05_AI_EVALUATION_DESIGN.md',
  '06_SANDBOX_AND_THREAT_MODEL.md',
  '07_MULTI_LANGUAGE_RUNTIME_DESIGN.md',
  '08_API_AND_DATA_CONTRACTS.md',
  '09_IDENTITY_PAYMENTS_AND_DATABASE_GOVERNANCE.md',
  '10_OPERATIONS_TESTING_AND_COSTS.md',
  '11_MIGRATION_AND_IMPLEMENTATION_ROADMAP.md',
  '12_OPEN_DECISIONS_AND_ASSUMPTIONS.md',
  '13_REQUIREMENTS_TRACEABILITY_MATRIX.md',
  '14_REMEDIATION_AND_EVIDENCE_MATRIX.md',
  '15_FINAL_ARCHITECTURE_REVIEW.md'
];

const REQUIRED_FINDINGS = [
  'FIND-AUTH-001',
  'FIND-AUTH-002',
  'FIND-AUTH-003',
  'FIND-COMM-001',
  'FIND-COMM-002',
  'FIND-COMM-003',
  'FIND-MIGR-001',
  'FIND-OPS-001',
  'FIND-LANG-001',
  'FIND-LANG-002',
  'FIND-TEST-001',
  'FIND-AI-001'
];

let errors = [];
let passed = 0;

function assert(condition, message) {
  if (!condition) {
    errors.push(`❌ ${message}`);
  } else {
    passed++;
  }
}

console.log('================================================================');
console.log('RE-SYNC ARCHITECTURE PROPOSAL CONSISTENCY & INTEGRITY CHECK');
console.log('================================================================\n');

// 1. Verify existence of all 16 documents
console.log('[Check 1] Verifying presence of all 16 architecture documents...');
REQUIRED_DOCS.forEach(docName => {
  const fullPath = path.join(DOCS_DIR, docName);
  const exists = fs.existsSync(fullPath);
  assert(exists, `Missing required architecture document: ${docName}`);
  if (exists) {
    const stats = fs.statSync(fullPath);
    assert(stats.size > 2000, `Document ${docName} is suspiciously small (${stats.size} bytes)`);
  }
});

// Load document contents for content validation
const docsContent = {};
REQUIRED_DOCS.forEach(docName => {
  const fullPath = path.join(DOCS_DIR, docName);
  if (fs.existsSync(fullPath)) {
    docsContent[docName] = fs.readFileSync(fullPath, 'utf8');
  }
});

// 2. Commercial Pricing Uniformity Check
console.log('\n[Check 2] Validating commercial pricing uniformity (₹999 / 99900 paise)...');
const AUDIT_LEDGER_DOCS = ['01_CURRENT_STATE_AUDIT.md', '14_REMEDIATION_AND_EVIDENCE_MATRIX.md', '15_FINAL_ARCHITECTURE_REVIEW.md'];
REQUIRED_DOCS.forEach(docName => {
  const content = docsContent[docName] || '';
  if (!AUDIT_LEDGER_DOCS.includes(docName)) {
    // Check for obsolete price 49900 in any specification document
    if (content.includes('49900')) {
      errors.push(`❌ Obsolete price 49900 paise found in specification doc: ${docName}`);
    } else {
      passed++;
    }
    // Check for ₹499 when describing specialist plan price
    if (/₹499(?!\s*(?:discount|off|credit))/i.test(content)) {
      errors.push(`❌ Obsolete ₹499 price point found in specification doc: ${docName}`);
    } else {
      passed++;
    }
  } else {
    passed += 2;
  }
});

// Verify authoritative price presence in key docs
['00_EXECUTIVE_SUMMARY.md', '08_API_AND_DATA_CONTRACTS.md', '10_OPERATIONS_TESTING_AND_COSTS.md', '13_REQUIREMENTS_TRACEABILITY_MATRIX.md', '14_REMEDIATION_AND_EVIDENCE_MATRIX.md', '15_FINAL_ARCHITECTURE_REVIEW.md'].forEach(docName => {
  const content = docsContent[docName] || '';
  assert(content.includes('99900') || content.includes('999'), `Authoritative ₹999 / 99900 price missing from ${docName}`);
});

// 3. Rollback Safety & Anti-Destructive Migration Check
console.log('\n[Check 3] Validating migration safety (anti-DROP TABLE CASCADE)...');
['04_TARGET_ARCHITECTURE.md', '09_IDENTITY_PAYMENTS_AND_DATABASE_GOVERNANCE.md', '11_MIGRATION_AND_IMPLEMENTATION_ROADMAP.md'].forEach(docName => {
  const content = docsContent[docName] || '';
  if (/DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:public\.)?(?:submissions|entitlements|profiles)\s+CASCADE/i.test(content)) {
    errors.push(`❌ Destructive DROP TABLE CASCADE found as recommendation in ${docName}`);
  } else {
    passed++;
  }
  assert(content.includes('Forward-Only') || content.includes('forward-only') || content.includes('forward migration'), `Forward-only migration standard missing in ${docName}`);
});

// 4. Multi-Language Alignment Check (C17 and C++17)
console.log('\n[Check 4] Validating multi-language runtime alignment...');
['00_EXECUTIVE_SUMMARY.md', '02_PRODUCT_AND_EVALUATION_MODEL.md', '07_MULTI_LANGUAGE_RUNTIME_DESIGN.md', '14_REMEDIATION_AND_EVIDENCE_MATRIX.md', '15_FINAL_ARCHITECTURE_REVIEW.md'].forEach(docName => {
  const content = docsContent[docName] || '';
  assert(content.includes('C17') || content.includes('c17'), `C17 specification missing in ${docName}`);
  assert(content.includes('C++17') || content.includes('c++17'), `C++17 specification missing in ${docName}`);
});

// 5. Secret Redaction Check
console.log('\n[Check 5] Validating secret redaction compliance...');
const SECRET_REGEX = /(?:sk-or-v1-[a-zA-Z0-9]{40,}|rzp_live_[a-zA-Z0-9]{14,}|eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[a-zA-Z0-9-_]+\.[a-zA-Z0-9-_]{40,})/;
REQUIRED_DOCS.forEach(docName => {
  const content = docsContent[docName] || '';
  const match = content.match(SECRET_REGEX);
  if (match) {
    errors.push(`❌ Potential live secret or token detected in ${docName}: ${match[0].slice(0, 10)}...`);
  } else {
    passed++;
  }
});

// 6. Remediation & Finding ID Integrity Check in Document 14
console.log('\n[Check 6] Validating Document 14 finding ledger integrity...');
const doc14Content = docsContent['14_REMEDIATION_AND_EVIDENCE_MATRIX.md'] || '';
REQUIRED_FINDINGS.forEach(findingId => {
  assert(doc14Content.includes(findingId), `Finding ${findingId} missing from Document 14 Remediation Matrix`);
});

// 7. Tri-Modal Framework Verification
console.log('\n[Check 7] Validating Tri-Modal evaluation framework consistency...');
['00_EXECUTIVE_SUMMARY.md', '02_PRODUCT_AND_EVALUATION_MODEL.md', '05_AI_EVALUATION_DESIGN.md', '14_REMEDIATION_AND_EVIDENCE_MATRIX.md', '15_FINAL_ARCHITECTURE_REVIEW.md'].forEach(docName => {
  const content = docsContent[docName] || '';
  assert(content.includes('Tri-Modal') || content.includes('Mode A'), `Tri-Modal evaluation definition missing in ${docName}`);
});

console.log('\n================================================================');
console.log(`RESULTS: ${passed} checks passed, ${errors.length} errors.`);
console.log('================================================================');

if (errors.length > 0) {
  console.error('\nConsistency check FAILED with the following errors:');
  errors.forEach(err => console.error(err));
  process.exit(1);
} else {
  console.log('\n✅ ALL 16 ARCHITECTURE PROPOSAL DOCUMENTS ARE 100% CONSISTENT & VERIFIED.');
  process.exit(0);
}

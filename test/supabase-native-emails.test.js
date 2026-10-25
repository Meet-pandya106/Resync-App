/**
 * Re-Sync — Native Supabase Auth & Security Email Templates Test Suite
 * 
 * Verifies:
 * 1. Completeness: All 13 native Supabase GoTrue templates exist on disk.
 * 2. Manifest Integrity: templates.json maps all 13 templates with subjects and required variables.
 * 3. Variable Compliance: All template tags match official GoTrue documentation.
 *    Strictly enforces zero unsupported/hallucinated variables (e.g. {{ .Timestamp }}, {{ .PlanName }}).
 * 4. Structural Quality: Well-formed HTML, dark cybernetic styling, table-based layout, preheader text, and footers.
 * 5. Security & Hygiene: Zero raw credentials, API secrets, or unredacted tokens.
 * 6. Scope Boundaries: Clear separation between native auth notifications and out-of-scope transactional events.
 */

const fs = require('fs');
const path = require('path');

describe('Native Supabase Auth Email Templates Suite', () => {
  const TEMPLATES_ROOT = path.join(__dirname, '..', 'supabase', 'templates');
  const MANIFEST_PATH = path.join(TEMPLATES_ROOT, 'templates.json');

  const VALID_GOTRUE_VARIABLES = new Set([
    '.ConfirmationURL',
    '.Token',
    '.TokenHash',
    '.SiteURL',
    '.Email',
    '.NewEmail',
    '.OldEmail',
    '.Phone',
    '.OldPhone',
    '.Provider',
    '.FactorType',
    '.Data'
  ]);

  const EXPECTED_TEMPLATES = [
    { id: 'confirm_signup', category: 'auth', file: 'auth/confirm_signup.html' },
    { id: 'invite_user', category: 'auth', file: 'auth/invite_user.html' },
    { id: 'magic_link', category: 'auth', file: 'auth/magic_link.html' },
    { id: 'change_email_address', category: 'auth', file: 'auth/change_email_address.html' },
    { id: 'reset_password', category: 'auth', file: 'auth/reset_password.html' },
    { id: 'reauthentication', category: 'auth', file: 'auth/reauthentication.html' },
    { id: 'password_changed', category: 'security', file: 'security/password_changed.html' },
    { id: 'email_changed', category: 'security', file: 'security/email_changed.html' },
    { id: 'phone_changed', category: 'security', file: 'security/phone_changed.html' },
    { id: 'identity_linked', category: 'security', file: 'security/identity_linked.html' },
    { id: 'identity_removed', category: 'security', file: 'security/identity_removed.html' },
    { id: 'mfa_factor_added', category: 'security', file: 'security/mfa_factor_added.html' },
    { id: 'mfa_factor_removed', category: 'security', file: 'security/mfa_factor_removed.html' }
  ];

  test('manifest templates.json exists and contains exactly 13 template definitions', () => {
    expect(fs.existsSync(MANIFEST_PATH)).toBe(true);
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const manifest = JSON.parse(raw);

    expect(Array.isArray(manifest.templates)).toBe(true);
    expect(manifest.templates.length).toBe(13);

    const ids = manifest.templates.map(t => t.id);
    for (const expected of EXPECTED_TEMPLATES) {
      expect(ids).toContain(expected.id);
    }
  });

  test('all 13 template HTML files exist on disk and are non-empty', () => {
    for (const t of EXPECTED_TEMPLATES) {
      const filePath = path.join(TEMPLATES_ROOT, t.file);
      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf8');
      expect(content.length).toBeGreaterThan(200);
    }
  });

  test('every template uses ONLY valid GoTrue variables with zero unsupported tags', () => {
    const varRegex = /\{\{\s*(\.[A-Za-z0-9_]+)\s*\}\}/g;

    for (const t of EXPECTED_TEMPLATES) {
      const filePath = path.join(TEMPLATES_ROOT, t.file);
      const content = fs.readFileSync(filePath, 'utf8');

      let match;
      const foundVariables = [];
      while ((match = varRegex.exec(content)) !== null) {
        foundVariables.push(match[1]);
      }

      for (const v of foundVariables) {
        expect(VALID_GOTRUE_VARIABLES.has(v)).toBe(true);
      }
    }
  });

  test('auth templates with token verification contain required GoTrue variables', () => {
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const manifest = JSON.parse(raw);

    for (const entry of manifest.templates) {
      if (entry.requiredVariables && entry.requiredVariables.length > 0) {
        const filePath = path.join(__dirname, '..', entry.relativePath);
        const content = fs.readFileSync(filePath, 'utf8');

        for (const reqVar of entry.requiredVariables) {
          expect(content).toContain(reqVar);
        }
      }
    }
  });

  test('all templates maintain Re-Sync brand identity and dark cybernetic design', () => {
    for (const t of EXPECTED_TEMPLATES) {
      const filePath = path.join(TEMPLATES_ROOT, t.file);
      const content = fs.readFileSync(filePath, 'utf8');

      // Check DOCTYPE and core semantic elements
      expect(content.toLowerCase()).toContain('<!doctype html>');
      expect(content).toContain('<table');
      expect(content).toContain('role="presentation"');

      // Check brand colors and identifier
      expect(content).toContain('[ RE-SYNC ]');
      expect(content).toContain('#0a0a0a'); // Background
      expect(content).toContain('#121212'); // Container surface

      // Check preheader text
      expect(content).toContain('display: none;');

      // Check footer attribution
      expect(content).toContain('Re-Sync Terminal Platform');
    }
  });

  test('templates do not leak any hardcoded secrets, API keys, or private tokens', () => {
    const forbiddenPatterns = [
      /rzp_live_[a-zA-Z0-9]{14,}/,
      /rzp_test_[a-zA-Z0-9]{14,}/,
      /eyJhbGciOi[a-zA-Z0-9-_]+\.[a-zA-Z0-9-_]+\.[a-zA-Z0-9-_]+/,
      /-----BEGIN PRIVATE KEY-----/,
      /sk_live_[a-zA-Z0-9]+/,
      /re_[a-zA-Z0-9]{20,}/
    ];

    for (const t of EXPECTED_TEMPLATES) {
      const filePath = path.join(TEMPLATES_ROOT, t.file);
      const content = fs.readFileSync(filePath, 'utf8');

      for (const pattern of forbiddenPatterns) {
        expect(pattern.test(content)).toBe(false);
      }
    }
  });

  test('boundary verification: product-level emails are correctly identified as out-of-scope for native GoTrue', () => {
    const OUT_OF_SCOPE_NATIVE_EVENTS = [
      'PURCHASE_RECEIPT_CONFIRMATION',
      'SUBSCRIPTION_UPGRADE_NOTIFICATION',
      'SUBSCRIPTION_EXPIRATION_ALERT',
      'PER_LOGIN_SECURITY_ALERT',
      'CHALLENGE_SOLVED_ACHIEVEMENT',
      'ADMIN_BROADCAST_NEWSLETTER'
    ];

    // Read manifest to ensure no out-of-scope templates are wrongly claimed as native GoTrue
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
    const manifest = JSON.parse(raw);
    const templateIds = manifest.templates.map(t => t.id);

    for (const oos of OUT_OF_SCOPE_NATIVE_EVENTS) {
      expect(templateIds).not.toContain(oos.toLowerCase());
    }
  });
});

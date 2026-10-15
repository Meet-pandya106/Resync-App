# Changelog // Re-Sync Project

All notable changes to the Re-Sync coding simulation application are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] — 2026-10-14

### Security & Hardening
- **SEC-VULN-001**: Hardcoded secrets eradicated; fail-fast startup assertions mounted in `src/server.js`.
- **SEC-VULN-002**: Cleared credentials from `localStorage`; replaced with server-managed status panel in `src/profile.html`.
- **SEC-VULN-003**: Server-enforced plan pricing catalog (`PLAN_CATALOG`) preventing client-side price tampering.
- **SEC-VULN-004**: Eliminated fake payment bypass timer; wired cryptographic verification callback via `/api/client/verify-payment`.
- **SEC-VULN-005**: Updated `electron-builder` to `^26.15.3` and ran dependency audit, eliminating critical `tar` path traversal vulnerability.
- **SEC-VULN-006**: Restricted `open-external` IPC handler and `setWindowOpenHandler` strictly to `http:` and `https:` schemes.
- **SEC-VULN-007**: Introduced `getSafeRedirectTarget()` allowlist in `src/login.html` to prevent DOM XSS and open redirects.
- **SEC-VULN-008**: Implemented constant-time HMAC comparison with buffer length mismatch protection to prevent server RangeErrors.
- **SEC-VULN-009**: Configured defensive HTTP security headers via `helmet` and injected Content Security Policy (`<meta http-equiv="Content-Security-Policy">`) across all renderer HTML views.

### Architectural Improvements
- **Embedded Backend Microservice**: Automated spawning of Express server from `main.js` using Node child process with dynamic port allocation and `/health` readiness polling.
- **Dynamic Port Discovery**: Integrated `api-client.js` allowing renderer views to communicate seamlessly across dynamically allocated ports.
- **Razorpay Webhook**: Implemented `POST /api/client/webhook` with raw request body HMAC verification and idempotent entitlement upserts.
- **Subscription Expiry**: Enforced 30-day subscription lifecycles on verified payments.
- **Cybernetic Notification Engine**: Created `notify.js` to replace blocking native browser `alert()` dialogs with styled floating notifications.
- **Supabase Persistence**: Wired `profiles` and `entitlements` tables with strict Row Level Security (RLS) policies.
- **CI/CD Pipeline**: Configured GitHub Actions CI workflows for automated regression testing, secret scanning, and release artifact generation.

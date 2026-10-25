# Re-Sync Configuration & Environment Variable Reference

This document provides a comprehensive, verified encyclopedia of every configuration setting and environment variable used in Re-Sync.

---

## 1. Environment Variable Catalog

| Variable Name | Component | Status | Secret? | Type / Example | Default Value | Usage Scope | Purpose |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| `PORT` | `src/server.js` | Optional | No | Integer (`3000`) | `3000` | Dev / Test / Prod | Base TCP port for the local Express HTTP microservice daemon. |
| `NODE_ENV` | Global | Optional | No | String (`development`, `production`, `test`) | `development` | All Stages | Controls logging verbosity, test mocks, and rate limiting thresholds. |
| `PAYMENT_MODE` | `src/server.js` | **Required** | No | Enum (`test`, `production`) | `test` | Dev / Prod | Enforces payment gateway mode. In `test` mode, production charges are blocked. |
| `RAZORPAY_KEY_ID` | `src/server.js` | **Required** | No | String (`rzp_test_...`) | None | Dev / Prod | Public client identifier for Razorpay API requests and checkout frame. |
| `RAZORPAY_KEY_SECRET` | `src/server.js` | **Required** | **Yes** | String (`secret_key`) | None | Runtime Server | Private key used for HTTP Basic auth and HMAC-SHA256 signature verification. |
| `RAZORPAY_WEBHOOK_SECRET` | `src/server.js` | Optional | **Yes** | String (`webhook_sec`) | None | Runtime Server | Secret key used to verify raw byte signatures on inbound webhook events. |
| `SUPABASE_URL` | `src/server.js` | **Required** | No | URL (`https://xyz.supabase.co`) | None | Dev / Prod | REST and Auth API endpoint for the Supabase cloud project. |
| `SUPABASE_ANON_KEY` | `src/server.js` | **Required** | No | JWT String | None | Client / Server | Public anon JWT used for unprivileged client-side Supabase requests. |
| `SUPABASE_SERVICE_ROLE_KEY`| `src/server.js` | **Required** | **Yes** | JWT String | None | Runtime Server | Superuser JWT granting full database bypass. **Never exposed to client ASAR.** |
| `RESYNC_ADMIN_EMAILS` | `src/server.js`<br>`src/admin/guard.js` | Optional | No | Comma-separated strings | Empty | Runtime Server | Allowlisted email addresses authorized to claim administrative roles. |
| `ADMIN_EMAILS` | `src/server.js` | Optional | No | Comma-separated strings | Empty | Runtime Server | Legacy alias for `RESYNC_ADMIN_EMAILS`. |
| `RESYNC_API_BASE_URL` | `main.js` | Optional | No | URL (`http://127.0.0.1:3000`) | Empty (auto-detect) | Desktop Client | Overrides the local daemon API URL in packaged or remote desktop setups. |
| `AI_ADVISOR_API_KEY` | `src/services/ai-advisor.js` | Optional | **Yes** | String (`sk-or-v1-...`) | None | AI Mentorship | API key for OpenRouter LLM gateway to power Socratic diagnostics. |
| `OPENROUTER_API_KEY` | `src/services/ai-advisor.js` | Optional | **Yes** | String (`sk-or-v1-...`) | None | AI Mentorship | Legacy alias for `AI_ADVISOR_API_KEY`. |
| `AI_ADVISOR_MODEL` | `src/services/ai-advisor.js` | Optional | No | String (`anthropic/claude-3-haiku`) | `anthropic/claude-3-haiku` | AI Mentorship | Target LLM model identifier for Socratic mentoring prompts. |
| `ALLOWED_ORIGINS` | `src/server.js` | Optional | No | Comma-separated URLs | Localhost only | Security | Whitelist of permitted CORS origins for browser/API clients. |

---

## 2. Component Configuration Details

### 2.1 Server Startup & Payment Mode Guard
Lines 36–45 of `src/server.js` enforce startup invariants:
```javascript
// Validates payment mode at server boot
const paymentMode = process.env.PAYMENT_MODE || "test";
if (paymentMode === "production" && process.env.RAZORPAY_KEY_ID?.startsWith("rzp_test_")) {
  console.error("FATAL: PAYMENT_MODE is production but test key ID is configured.");
  process.exit(1);
}
```

### 2.2 Local Sandbox Allowlisted Variables
In `src/runner/local-sandbox.js:105-140`, child processes executing student code receive an explicitly filtered environment whitelist:
- System Paths: `PATH`, `Path`, `SYSTEMROOT`, `SystemRoot`, `WINDIR`, `ComSpec`, `COMSPEC`.
- Temporary Directories: `TEMP`, `TMP`.
- User Directories: `HOME`, `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`.
- Tool Runtimes: `NODE_PATH`, `JAVA_HOME`, `DOTNET_ROOT`.
- Explicit Safety Flags:
  - `PYTHONUNBUFFERED = "1"`
  - `PYTHONDONTWRITEBYTECODE = "1"`
  - `DOTNET_NOLOGO = "1"`
  - `DOTNET_CLI_TELEMETRY_OPTOUT = "1"`
- **Explicit Exclusion:** All other variables (including `SUPABASE_*`, `RAZORPAY_*`, `RESYNC_*`, and `AI_*`) are completely stripped from child process environments.

---

## 3. Secret Management & Packaging Rules

1. **ASAR Packaging Isolation:** Build rules in `package.json` (`build.files`) exclude `!**/.env*`, `!scripts/**/*`, and `!supabase/**/*`.
2. **Pre-Distribution Verification:** Executing `node scripts/verify-release-artifact.js` scans the packaged `app.asar` archive to confirm zero `.env` files or hardcoded API keys are bundled into client distributions.
3. **Redaction in Logs:** `src/admin/telemetry.js` and `src/server.js` mask email addresses and redact bearer tokens before recording events to ring-buffer loggers.

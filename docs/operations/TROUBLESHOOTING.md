# Re-Sync Troubleshooting & Diagnostic Runbook

This runbook provides actionable diagnostic procedures and verified recovery steps for common operational, development, testing, and packaging failures in Re-Sync.

---

## 1. Local Server Startup & Port Conflicts

### Symptom: `EADDRINUSE: address already in use :::3000`
- **Likely Cause:** A previously launched Node.js daemon or background test process did not terminate and continues listening on port 3000.
- **Diagnostic Command (PowerShell):**
  ```powershell
  Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object LocalAddress, LocalPort, OwningProcess, State
  ```
- **Corrective Steps:**
  1. Identify the PID holding port 3000 from the diagnostic command.
  2. Terminate the lingering process safely:
     ```powershell
     Stop-Process -Id <PID> -Force
     ```
  3. Re-run `npm run server` or `npm start`.
- **Built-in Resilience:** In development mode (`npm start`), `main.js:41-58` automatically scans ports 3001–3050 if port 3000 is occupied (`findFreePort()`).

---

## 2. Environment Variable & Configuration Issues

### Symptom: `FATAL: PAYMENT_MODE is production but test key ID is configured`
- **Likely Cause:** `.env` contains `PAYMENT_MODE=production` while `RAZORPAY_KEY_ID` begins with `rzp_test_`.
- **Diagnostic Check:** Inspect `.env` lines for `PAYMENT_MODE` and `RAZORPAY_KEY_ID`.
- **Corrective Steps:**
  1. Open `.env`.
  2. Ensure `PAYMENT_MODE=test` when using test credentials (`rzp_test_*`).
  3. Save `.env` and restart the daemon.

### Symptom: `Supabase client error: invalid API key / JWT`
- **Likely Cause:** `SUPABASE_ANON_KEY` or `SUPABASE_SERVICE_ROLE_KEY` contains placeholder strings or truncated tokens.
- **Diagnostic Command:**
  ```powershell
  Get-Content .env | Select-String "SUPABASE"
  ```
- **Corrective Steps:**
  1. Verify the project URL and keys in the Supabase Cloud dashboard under **Project Settings -> API**.
  2. Replace placeholders with active project keys.

---

## 3. CodeSpace Runner & Compiler Execution Errors

### Symptom: Evaluation returns `EXECUTION_ERROR: 'gcc' is not recognized` or `'javac' is not recognized`
- **Likely Cause:** Target language compilers (GCC, G++, JDK, Python) are not installed or are missing from the system `PATH`.
- **Diagnostic Commands:**
  ```powershell
  python --version
  node --version
  javac -version
  gcc --version
  ```
- **Corrective Steps:**
  1. Install the missing toolchain (e.g. MinGW-w64 for GCC, OpenJDK 17 for Java).
  2. Add the toolchain `bin/` directory to your system `PATH` environment variable.
  3. Restart your PowerShell terminal or IDE to inherit updated environment variables.

### Symptom: Evaluation returns `TIMEOUT_EXCEEDED: Execution timed out after 5000ms`
- **Likely Cause:** Student submitted code contains an infinite loop, blocking I/O call, or deadlocked thread.
- **Diagnostic Analysis:** This is the expected defensive behavior of `src/runner/local-sandbox.js:20`, terminating runaway child processes after 5,000ms using `killProcessTree()`.
- **Confirmation:** Verify that the response body contains `{ "status": "TIMEOUT", "score": 0 }`.

---

## 4. Test Suite Execution Issues

### Symptom: Port collision during `npm test`
- **Likely Cause:** A running application instance on port 3000 or port 3008 interferes with Supertest harnesses.
- **Diagnostic Command:**
  ```powershell
  Get-NetTCPConnection -LocalPort 3008 -ErrorAction SilentlyContinue
  ```
- **Corrective Steps:**
  1. Ensure no manual servers are running on port 3008 (`test/pentagi-assessment.test.js` binds to port 3008).
  2. Terminate running background tasks:
     ```powershell
     Get-Process -Name node -ErrorAction SilentlyContinue | Stop-Process -Force
     ```
  3. Re-run `npm test`.

---

## 5. Release Packaging & ASAR Audit Failures

### Symptom: `scripts/verify-release-artifact.js` fails with `Forbidden server files detected in ASAR`
- **Likely Cause:** `package.json` build exclusion patterns (`build.files`) were accidentally modified, allowing `src/server.js` or `.env` into the build archive.
- **Diagnostic Check:** Inspect `package.json` lines 34–97 to verify exclusion rules (`!src/server.js`, `!src/admin/**/*`, `!**/.env*`).
- **Corrective Steps:**
  1. Restore the exclusion rules in `package.json`.
  2. Recompile using `npm run dist`.
  3. Re-run `npm run verify:release` to confirm 10/10 checks pass.

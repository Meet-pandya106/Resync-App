# Re-Sync Developer Setup & Environment Guide

This guide provides step-by-step instructions for configuring, developing, testing, and building the Re-Sync platform on a local workstation.

---

## 1. System Requirements & Prerequisites

### 1.1 Operating Systems
- **Windows:** Windows 10 or Windows 11 (64-bit) — *Primary validated platform*.
- **macOS:** macOS 12 Monterey or later (Apple Silicon / Intel).
- **Linux:** Ubuntu 22.04 LTS / Debian 12 / Fedora 38.

### 1.2 Core Runtimes
- **Node.js:** Node.js `v20.x` or later (Tested on `v24.x`).
- **npm:** npm `v10.x` or later.
- **Git:** Git `v2.40+`.

### 1.3 Target Compilers & Interpreters (For Sandbox Challenges)
To support all 24 canonical challenges across all 5 languages, install:
- **Python:** Python 3.10+ with `pytest` (`python --version`).
- **Java:** OpenJDK 17 or 21 (`javac -version`, `java -version`).
- **C/C++:** GCC / G++ supporting C17 and C++17 (`gcc --version`, `g++ --version`) or MSVC on Windows.
- **Node.js:** Embedded runner uses host `node`.

---

## 2. Repository Clone & Dependency Installation

```powershell
# Clone the project repository
git clone https://github.com/your-username/resync-app.git
cd resync-app

# Install all dependencies (production + devDependencies)
npm install
```

---

## 3. Environment Variable Configuration

Copy `.env.example` to create your local `.env`:
```powershell
cp .env.example .env
```

Edit `.env` using your preferred text editor. Use the following verified template:

```ini
# ==============================================================================
# RE-SYNC LOCAL CONFIGURATION TEMPLATE
# ==============================================================================

# Daemon Networking
PORT=3000
NODE_ENV=development

# Razorpay Payment Gateway (Test Mode)
PAYMENT_MODE=test
RAZORPAY_KEY_ID=rzp_test_YourKeyIdHere
RAZORPAY_KEY_SECRET=YourRazorpaySecretHere
RAZORPAY_WEBHOOK_SECRET=YourWebhookSecretHere

# Supabase Auth & PostgreSQL Integration
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOi...your_anon_jwt...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...your_service_role_key...

# Administrative Identity Allowlist (Comma-separated emails)
RESYNC_ADMIN_EMAILS=admin@resync.local,developer@yourdomain.com

# Architect AI Advisor (Optional - OpenRouter)
AI_ADVISOR_API_KEY=sk-or-v1-...your_openrouter_key...
AI_ADVISOR_MODEL=anthropic/claude-3-haiku
```

---

## 4. Supabase Setup (Local or Cloud)

1. Create a free project on [Supabase.com](https://supabase.com).
2. Navigate to **Project Settings -> API** and copy:
   - `Project URL` -> Set as `SUPABASE_URL`.
   - `anon public` key -> Set as `SUPABASE_ANON_KEY`.
   - `service_role secret` key -> Set as `SUPABASE_SERVICE_ROLE_KEY`.
3. In the **SQL Editor**, execute the migration files located in `supabase/migrations/` in numerical order (from `20261014000000_core_schema.sql` to `20261019000000_subscription_lifecycle.sql`).

---

## 5. Razorpay Setup (Test Mode)

1. Register for a free account at [Razorpay.com](https://razorpay.com).
2. Switch the dashboard to **Test Mode**.
3. Navigate to **Settings -> API Keys** and generate a Test Key pair:
   - Copy `Key Id` (`rzp_test_*`) -> Set as `RAZORPAY_KEY_ID`.
   - Copy `Key Secret` -> Set as `RAZORPAY_KEY_SECRET`.
4. Ensure `PAYMENT_MODE=test` is set in `.env`.

---

## 6. Development Startup Workflows

### 6.1 Full Desktop Execution (Electron + Daemon)
```powershell
# Launches Electron, which starts the background Express server dynamically
npm start
```
- Electron will probe port 3000. If port 3000 is occupied, it scans ports 3001–3050 and launches on the first available port.

### 6.2 Standalone Daemon Execution
```powershell
# Starts only the Express server daemon
npm run server
```
- The server will listen on `http://127.0.0.1:3000`. You can inspect endpoints via Postman or browser at `http://127.0.0.1:3000/health`.

---

## 7. Running Tests & Verifications

```powershell
# Run the complete automated test suite (28 test suites, 545 passing tests)
npm test

# Run the dedicated PentAGI security reproduction suite (16 tests)
npx jest test/pentagi-assessment.test.js

# Validate canonical challenge catalog integrity across all 4 tiers
npm run verify:catalog

# Audit packaged release ASAR archive against secret leakage
npm run verify:release
```

---

## 8. Build and Packaging

To build the standalone desktop application package:
```powershell
npm run dist
```
This runs `electron-builder` and generates an unpacked application in `release/win-unpacked/`.  
Verify the archive with:
```powershell
npm run verify:release
```

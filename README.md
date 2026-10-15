# Re-Sync // Real-Time Interactive Coding Simulation & System Debugger

Re-Sync is an immersive, cybernetic desktop coding simulation platform built on **Electron**, **Node.js/Express**, **Supabase Auth & Database**, and **Razorpay Payments**. Designed for advanced developer training, users connect to a simulated network matrix, diagnose distributed codebase faults, synchronize directed acyclic graph (DAG) nodes, and elevate their system clearance levels.

---

## Architecture Overview

Re-Sync adopts a secure multi-process decoupled desktop architecture:

```
┌────────────────────────────────────────────────────────┐
│                   Re-Sync Desktop                      │
│                                                        │
│  ┌─────────────────────────┐  IPC  ┌────────────────┐  │
│  │    Electron Renderer    │◄─────►│ Electron Main  │  │
│  │ (HTML5/CSS3/Cyber-UI)   │       │   Process      │  │
│  └───────────┬─────────────┘       └────────┬───────┘  │
│              │ HTTP                         │ Spawn    │
│              ▼                              ▼          │
│  ┌──────────────────────────────────────────────────┐  │
│  │      Hardened Node.js/Express Microservice       │  │
│  │     (Dynamic Port Discovery, Helmet, Rate Limit)  │  │
│  └───────────────────┬──────────────────────────────┘  │
└──────────────────────┼─────────────────────────────────┘
                       │ HTTPS / TLS 1.3
         ┌─────────────┴─────────────┐
         ▼                           ▼
┌───────────────────┐     ┌──────────────────────┐
│  Supabase Cloud   │     │  Razorpay Payment    │
│ (Auth, RLS, DB)   │     │ (Orders, Signatures) │
└───────────────────┘     └──────────────────────┘
```

1. **Electron Main Process (`main.js`)**: Manages the native application lifecycle, establishes protocol security, enforces single-instance locks, and automatically spawns the background Express microservice on an available local port with continuous health polling.
2. **Hardened Microservice (`src/server.js`)**: Encapsulates secret credentials, performs constant-time cryptographic HMAC verification on transactions, enforces server-controlled plan pricing, and manages subscription entitlements in Supabase.
3. **Renderer Layer (`src/*.html`)**: Cyberpunk retro-terminal user interface with zero-latency visual code editing, DAG canvas rendering, dynamic API port discovery, and native audio feedback.

---

## Tech Stack

| Component | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Desktop Runtime** | Electron | `^31.0.0` | Cross-platform native windowing & sandboxed execution |
| **Backend Service** | Express / Node.js | `^5.2.1` | Local microservice API for auth & payment verification |
| **Database & Identity**| Supabase (`@supabase/supabase-js`) | `^2.117.3` | Cloud authentication, profile tables, and RLS entitlements |
| **Payment Gateway** | Razorpay SDK | `^2.9.8` | Payment checkout and HMAC SHA256 cryptographic verification |
| **Testing** | Jest & Supertest | `^30.5.2` | Automated security and architectural regression suites |
| **Build & Packaging** | Electron-Builder | `^26.15.3` | Multi-platform Windows NSIS / DMG packaging |

---

## Prerequisites

- **Node.js**: `v18.0.0` or higher (`v20.x` LTS recommended)
- **npm**: `v9.0.0` or higher
- **Supabase Account**: Project URL and Service Role Key (for database migrations and server queries)
- **Razorpay Account**: Test or Live Key ID and Key Secret

---

## Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Meet-pandya106/Resync-App.git
   cd Resync-App
   ```

2. **Install project dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Copy the `.env.example` template to `.env`:
   ```bash
   cp .env.example .env
   ```

---

## Environment Variables

| Variable | Description | Required | Scope |
| :--- | :--- | :---: | :--- |
| `RAZORPAY_KEY_ID` | Razorpay Key ID (`rzp_test_*` or `rzp_live_*`) | Yes | Server & Checkout |
| `RAZORPAY_KEY_SECRET` | Secret key used to verify HMAC payment signatures | Yes | Server-only |
| `RAZORPAY_WEBHOOK_SECRET` | Secret configured on Razorpay Dashboard for webhooks | Optional | Server-only |
| `SUPABASE_URL` | Cloud project URL (`https://<project-ref>.supabase.co`) | Yes | Server & Client |
| `SUPABASE_ANON_KEY` | Public Supabase anonymous client key | Yes | Client Auth |
| `SUPABASE_SERVICE_ROLE_KEY` | High-privilege secret key to bypass RLS for entitlements | Yes | Server-only |
| `OPENROUTER_API_KEY` | OpenRouter API Key for AI Socratic advisor (optional) | Optional | Server-only |
| `OPENROUTER_MODEL` | Approved zero-cost model (`:free` suffix enforced) | Optional | Server-only |
| `PORT` | Local default port for backend microservice (defaults to 3000) | Optional | Server-only |

---

## Running in Development

To start Re-Sync in development mode:
```bash
# Launch Electron desktop application (automatically starts background backend)
npm start

# Or run the backend microservice independently:
npm run server
```
*Electron will automatically find an available port starting at 3000, spawn the local Express microservice, poll `/health` until responsive, and display the primary matrix window.*

---

## Running Automated Verification & Security Tests

Re-Sync includes a complete test suite covering execution sandboxing, deterministic code evaluation, zero-budget AI integration, and security controls:

```bash
# Run all 59 automated test suites
npm test

# Run individual test suites:
npm run test:security     # 33 security regression tests (auth, payments, headers, RLS)
npm run test:evaluator    # 9 behavioral evaluation tests (Python, JS, C, C++, Java)
npm run test:runner       # 8 sandbox execution tests (isolation, timeouts, memory)
npm run test:ai           # 5 zero-budget AI advisor tests (model allowlist, degradation)
npm run test:api          # 4 submissions evaluation API integration tests
npm run verify:docs       # 119-rule architecture proposal consistency validator
```

---

## Building the Windows Installer

Package the desktop binary for distribution (automatically injects `NODE_ENV=production`):
```bash
npm run dist
```
*The packaged Windows installer (`Re-Sync Setup 1.0.0.exe`) will be generated inside the `release/` directory.*

---

## Project Structure

```text
├── main.js                  # Electron main process & backend supervisor
├── preload.js               # Sandboxed IPC bridge (contextIsolation)
├── package.json             # Manifest, scripts, and electron-builder rules
├── .env.example             # Documented zero-budget environment variable template
├── .gitignore               # Strict exclusion of secrets and build artifacts
├── SECURITY_AUDIT_REPORT.md # Security audit documentation
├── build/                   # Application icons & NSIS signing assets
├── docs/                    # Architecture proposal suite (Docs 00 through 15)
├── scripts/                 # Consistency validation tooling
├── test/
│   ├── security.test.js     # Cryptographic & entitlement regression tests
│   ├── evaluator.test.js    # Behavioral evaluation & exploit reduction tests
│   ├── runner.test.js       # Sandboxed multi-language execution tests
│   ├── ai-advisor.test.js   # Zero-budget OpenRouter guardrail tests
│   └── api-evaluate.test.js # Submissions evaluation HTTP API tests
└── src/
    ├── server.js            # Hardened Express backend service
    ├── runner/              # Multi-language sandbox runner (Python, JS, Java, C, C++)
    ├── evaluator/           # Deterministic test harness & challenge registry
    ├── services/            # Zero-budget AI Socratic advisor
    ├── index.html           # System access portal & terminal
    ├── login.html           # Authentication gateway (Email, Operator, OAuth)
    ├── menu.html            # Scenario selector & clearance verification
    ├── scenario.html        # Interactive network matrix coding workspace
    ├── payment.html         # Razorpay checkout & cryptographic verification
    ├── profile.html         # Operator settings & clearance telemetry
    ├── leaderboard.html     # System rankings & performance metrics
    ├── js/
    │   ├── api-client.js    # Dynamic port discovery client
    │   ├── notify.js        # Cyberpunk floating notification system
    │   └── supabase-auth.js # Supabase client session management
    └── assets/              # Audio, sound effects, and vector graphic assets
```

---

## Security & Academic Integrity

This project is built under strict defensive engineering principles:
- **Zero In-Source Secrets**: Secrets are loaded strictly at startup.
- **Fail-Closed Entitlement Checks**: Clearance tiers (`GUEST` vs `SPECIALIST`) are verified cryptographically server-side.
- **Defense in Depth**: Content Security Policy meta tags and hardened Electron navigation allowlists prevent injection attacks.

For vulnerability disclosure, refer to [SECURITY.md](SECURITY.md).

---

## License

This software is developed for academic evaluation, research, and educational coding simulation. See [LICENSE](LICENSE) for terms.

# RE-SYNC — TARGET ARCHITECTURE SPECIFICATION

**Document ID:** `DOC-RESYNC-TGT-006`  
**Classification:** Target Architecture & Design Specification  
**Author:** Coordinated Senior Engineering Team  
**Date:** October 14, 2026  
**Status:** Recommended Production Design (Ready for Review)  

---

## 1. Architectural Philosophy & Objectives

The target architecture resolves the fundamental security and operational paradox of the current system: **a desktop client attempting to run its own confidential server**.

The design optimizes for:
1. **Uncompromised Secret Isolation:** Zero merchant secrets, webhook secrets, or service-role keys distributed in the client application.
2. **Operational Simplicity:** A single modular hosted Node.js service (or Supabase Edge Functions), eliminating distributed microservice complexity.
3. **Resilience to Cloud Webhooks:** A public, reachable HTTPS endpoint for Razorpay webhooks.
4. **Minimal Operational Overhead:** Serverless or lightweight PaaS hosting with negligible monthly operating costs appropriate for a small indie/academic project.
5. **Seamless Desktop Experience:** Electron focuses purely on high-performance local rendering, game mechanics, and secure IPC.

---

## 2. Target System Context

```mermaid
flowchart TD
    subgraph ClientTier ["Client Tier (Distributed End-User Devices)"]
        subgraph ElectronApp ["Re-Sync Desktop Application (Electron 31)"]
            MainProc["Electron Main Process<br/>- Window Lifecycle<br/>- Protocol Handler<br/>- System Tray / Crash Reports"]
            Preload["Hardened Preload Bridge<br/>- Safe IPC Invocation"]
            Renderer["Renderer Views (HTML5/CSS3/ES6)<br/>- Scenario DAG Canvas<br/>- Code Editor & Heuristic Evaluator<br/>- Local HUD & Settings"]
            LocalData[("Local Storage<br/>- Cached Node Positions<br/>- Local Preferences<br/>- Offline Progress Buffer")]
        end
    end

    subgraph CloudEdge ["Cloud Boundary (Public Internet / HTTPS)"]
        EdgeGateway["Cloud API Gateway / Reverse Proxy<br/>(Cloudflare / Caddy / TLS 1.3)"]
    end

    subgraph BackendTier ["Authoritative Backend Tier (Managed Cloud PaaS)"]
        HostedAPI["Re-Sync Authoritative Backend API<br/>(Node.js / Express or Edge Functions)<br/>- Session Token Verification<br/>- Razorpay Order Factory<br/>- Signature Cryptographic Verifier<br/>- Webhook Ingestion Engine<br/>- Entitlement Ledger Manager<br/>- Administrative Namespace"]
        SecretVault[("Cloud Secret Environment<br/>- RAZORPAY_KEY_SECRET<br/>- RAZORPAY_WEBHOOK_SECRET<br/>- SUPABASE_SERVICE_ROLE_KEY")]
    end

    subgraph DataTier ["Data & Identity Tier (Managed Services)"]
        SupaAuth["Supabase Auth Service<br/>(OAuth Providers & JWT Issuer)"]
        SupaPostgres[("Supabase PostgreSQL DB<br/>- RLS Enabled on All Tables<br/>- schema: profiles, entitlements, audit_log")]
        RazorpayCloud["Razorpay Payment Platform<br/>(Orders API & Cloud Webhooks)"]
    end

    %% Client Interactions
    Renderer <--> LocalData
    Renderer <--> Preload
    Preload <--> MainProc
    Renderer -- "HTTPS /auth/v1/* (ANON KEY)" --> SupaAuth
    Renderer -- "HTTPS https://api.resync.app (User JWT)" --> EdgeGateway
    EdgeGateway --> HostedAPI

    %% Backend Interactions
    HostedAPI <--> SecretVault
    HostedAPI -- "Admin Query (Service Role Key)" --> SupaPostgres
    HostedAPI -- "Create Order (API Secret)" --> RazorpayCloud
    RazorpayCloud -- "Inbound Webhooks (HTTPS POST)" --> EdgeGateway
```

---

## 3. Trust Boundaries & Secret Allocation

| Environment | Hosted Location | Allowed Credentials | Strictly Prohibited Credentials | Security Rationale |
|---|---|---|---|---|
| **Electron Desktop Client** | User PC / Mac | `SUPABASE_URL`<br/>`SUPABASE_ANON_KEY`<br/>`RAZORPAY_KEY_ID`<br/>`CLIENT_VERSION` | `SUPABASE_SERVICE_ROLE_KEY`<br/>`RAZORPAY_KEY_SECRET`<br/>`RAZORPAY_WEBHOOK_SECRET`<br/>Database Passwords | The desktop client is completely untrusted. Any secret shipped inside `app.asar` or a client-side config is considered compromised immediately upon distribution. |
| **Hosted Backend API** | Cloud PaaS (Render / Railway / Supabase Edge) | `SUPABASE_URL`<br/>`SUPABASE_SERVICE_ROLE_KEY`<br/>`RAZORPAY_KEY_ID`<br/>`RAZORPAY_KEY_SECRET`<br/>`RAZORPAY_WEBHOOK_SECRET`<br/>`ALLOWED_ORIGINS` | Client Private Tokens<br/>Unencrypted User Passwords | Confidential execution environment protected by cloud infrastructure controls. Holds merchant signing keys and privileged database keys. |
| **Supabase PostgreSQL** | Supabase Cloud | Database Internal Config<br/>Service Role<br/>Anon Role | N/A | Row Level Security (RLS) is enabled on all tables as defense-in-depth against direct client PostgREST queries. |

---

## 4. Target API Design

All client-to-backend communication moves from `http://localhost:<PORT>` to a secure, authoritative HTTPS endpoint (`https://api.resync.app`):

### 4.1 Order Creation (`POST /api/v1/orders`)
- **Headers:** `Authorization: Bearer <supabase_jwt>`, `Content-Type: application/json`
- **Body:** `{ "plan_id": "specialist_monthly" }`
- **Behavior:** Server extracts `user_id` from the validated Supabase JWT, looks up the server-controlled `PLAN_CATALOG`, issues an order via Razorpay API with `notes: { user_id, plan_id }`, and stores a `pending` payment record.
- **Response (200 OK):** `{ "order_id": "order_xyz", "amount": 99900, "currency": "INR", "key_id": "rzp_live_..." }`

### 4.2 Payment Verification (`POST /api/v1/payments/verify`)
- **Headers:** `Authorization: Bearer <supabase_jwt>`, `Content-Type: application/json`
- **Body:** `{ "razorpay_order_id": "...", "razorpay_payment_id": "...", "razorpay_signature": "..." }`
- **Behavior:**
  1. Validates caller JWT (`user_id = req.user.id`).
  2. Verifies HMAC-SHA256 signature against `RAZORPAY_KEY_SECRET` using `timingSafeEqual`.
  3. Verifies that the `order_id` belongs to the authenticated `user_id`.
  4. Upserts entitlement in `public.entitlements` with `user_id = req.user.id`, `expires_at = NOW() + 30 days`, and `is_active = true`.
- **Response (200 OK):** `{ "success": true, "clearance": "SPECIALIST", "expires_at": "2026-11-13T..." }`

### 4.3 Webhook Ingestion (`POST /api/v1/webhooks/razorpay`)
- **Headers:** `X-Razorpay-Signature: <hex_signature>`, `Content-Type: application/json`
- **Body:** Raw JSON payload stream.
- **Behavior:**
  1. Validates HMAC signature against `RAZORPAY_WEBHOOK_SECRET` over raw bytes.
  2. Parses event. If `payment.captured`, extracts `payload.payment.entity.notes.user_id`.
  3. Idempotently upserts `public.entitlements` with `onConflict: "razorpay_payment_id"`.
  4. Returns `200 OK { "received": true }` within 2 seconds to satisfy Razorpay's retry SLA.

### 4.4 Entitlement Clearance (`GET /api/v1/entitlements/me`)
- **Headers:** `Authorization: Bearer <supabase_jwt>`
- **Behavior:** Returns current active clearance level (`GUEST`, `OPERATOR`, `SPECIALIST`) and remaining expiration time.

### 4.5 Account Erasure (`DELETE /api/v1/account`)
- **Headers:** `Authorization: Bearer <supabase_jwt>`
- **Behavior:** Deletes user's entitlements, profile, and executes `supabaseAdmin.auth.admin.deleteUser(user.id)`.

---

## 5. Architectural Trade-Off Analysis

| Architectural Decision | Option A: Status Quo (Local Server in Electron) | Option B: Proposed Target (Cloud-Hosted Backend) | Option C: Direct Supabase + Edge Functions | Recommended Choice & Rationale |
|---|---|---|---|---|
| **Secret Management** | Secrets bundled in `.env` or injected at build time. High leak risk. | Secrets stored in managed cloud environment variables (e.g. Render/Railway). | Secrets stored in Supabase Vault / Edge Function secrets. | **Option B or C.** Eliminates desktop secret extraction risk entirely. |
| **Razorpay Webhooks** | Blocked. Cloud cannot connect to `localhost`. | Fully functional. Cloud connects to public domain over HTTPS. | Fully functional via Edge Function HTTPS URL. | **Option B or C.** Essential for payment capture reliability. |
| **Operational Cost** | \$0 / month (Runs on client hardware). | Free to \$5 / month on starter cloud tiers (Render, Railway, Fly.io). | Free tier included with Supabase. | **Option C (Supabase Edge) or B (Starter Container)** provides enterprise security at zero or trivial cost. |
| **Offline Capability** | Local server starts offline, but payments and remote auth still fail without internet. | Requires internet for payments, auth, and clearance check. Cached progress runs offline. | Requires internet for cloud operations. | **Option B / C.** Re-Sync already requires internet for Supabase login and Razorpay checkout; decoupling adds zero extra offline penalty. |
| **Packaging Complexity** | Packaging must manage Node child processes, port conflicts, and ASAR bundling. | Desktop app is pure static frontend + Electron wrapper. Simple and lightweight. | Desktop app is pure static frontend. | **Option B / C** dramatically simplifies desktop packaging and eliminates startup port races. |

---

## 6. Authorization & Data Governance Design

To prevent privilege escalation and IDOR/BOLA attacks, four distinct concepts are separated:

```mermaid
flowchart LR
    Identity["1. Identity (Authentication)<br/>- Managed by Supabase Auth<br/>- Validated via JWT signature & sub"]
    Roles["2. Role (Administrative Authz)<br/>- Checked in profiles.role or JWT metadata<br/>- Grants access to /api/admin/*"]
    Payment["3. Payment State<br/>- Razorpay transaction ledger<br/>- Proof of financial settlement"]
    Entitlement["4. Entitlement (Feature Authorization)<br/>- Active clearance tier in DB<br/>- Evaluates plan_id & NOW() < expires_at"]

    Identity --> Roles
    Identity --> Entitlement
    Payment --> Entitlement
```

1. **Authentication:** Establishes *who the user is* (`user.id`). Enforced cryptographically by Supabase Auth JWT validation on every API call.
2. **Authorization (Roles):** Establishes *what administrative actions the user can take*. Must be verified against `profiles.role` or protected Supabase metadata, failing closed if undefined.
3. **Payment State:** Authoritative record of funds transferred via Razorpay. Immutable transaction ledger.
4. **Entitlement State:** Business logic determining *which scenarios the user is permitted to load*. Derived from verified payment state and bounded by `expires_at`.

Client-side UI state, request bodies, or local flags must **never** be the sole basis of an entitlement or access decision.

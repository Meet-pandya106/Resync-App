# RE-SYNC — IDENTITY, PAYMENTS & DATABASE GOVERNANCE SPECIFICATION
## Document 09: Supabase Identity, Hardened RLS Governance, Authoritative Orders & Migration Safety

**Document ID:** `DOC-RESYNC-ARCH-09`  
**Classification:** Identity, Commercial Systems & Data Governance Architecture  
**Authors:** Application Security Architect, Payment Systems Specialist, Database Architect  
**Date:** October 14, 2026  
**Status:** Recommended Production Specification (Remediated)  
**Target Repository:** `c:\Resync-App`  

---

### 1. Unified Identity & Authorization Governance

#### 1.1 Four-Tier Access Hierarchy
To prevent horizontal privilege escalation, vertical self-promotion, and Insecure Direct Object References (IDOR/BOLA), Re-Sync enforces a strict four-layer access model:

```mermaid
flowchart TD
    subgraph Layer1 ["1. Authentication (Identity)"]
        Token["Supabase Auth JWT<br/>Validated via Cryptographic Asymmetric Keys<br/>Authoritative Claims: sub (user_id), email, aud"]
    end

    subgraph Layer2 ["2. Authorization (System Roles & Permissions)"]
        RoleCheck["Role Evaluation via public.user_roles<br/>Roles: 'user', 'specialist', 'moderator', 'admin'<br/>Strictly immutable by end-users"]
    end

    subgraph Layer3 ["3. Commercial Entitlement (Feature Gating)"]
        EntitlementCheck["Authoritative Entitlement State<br/>Table: public.entitlements<br/>Formula: is_active = true AND (expires_at IS NULL OR expires_at > NOW())"]
    end

    subgraph Layer4 ["4. Financial & Audit Ledger"]
        Ledger["Double-Entry Transaction Ledger<br/>Tables: public.payment_orders & public.payment_events<br/>Idempotent webhook tracking & HMAC proof"]
    end

    Token --> RoleCheck
    Token --> EntitlementCheck
    Ledger --> EntitlementCheck
```

#### 1.2 Access Decision Rules & Hard Boundaries:
1. **Zero Client Trust for Identity:** The backend API **always** extracts `user_id` from the cryptographically verified JWT (`req.user.id`). Any `user_id` passed in request bodies or query parameters is strictly ignored.
2. **Admin Namespace Gating:** Endpoints under `/api/admin/*` require that the authenticated caller possesses the `admin` role in `public.user_roles`. Non-admin or unauthenticated callers fail closed with HTTP 403 Forbidden or 401 Unauthorized.
3. **Scenario Access Gating:** The C Vortex scenario (Scenario C) requires active `SPECIALIST` clearance. The entitlement check must verify both active status and non-expiration.

---

### 2. Comprehensive Resource Authorization Matrix

The following matrix defines the authoritative read, insert, update, and delete permissions across all system resources:

| Resource / Table | Anonymous Client | Authenticated User | Admin User | Trusted Backend (`service_role`) | Authoritative Source of Truth |
|---|:---:|:---:|:---:|:---:|---|
| **`auth.users`** | None | Read own account | None (via API) | Full Management | Supabase Auth Provider |
| **`public.profiles`** | None | Read all; Update own `display_name`, `avatar_url` ONLY | Read all; Update user status | Full Management | PostgreSQL / Auth Hook |
| **`public.user_roles`** | None | Read own role | Read all; Grant/Revoke roles | Full Management | Database Trigger / Admin API |
| **`public.challenges`** | Read public specs | Read public specs | Create / Update / Archive | Full Management | Backend Scenario Repository |
| **`hidden_test_cases`** | None (BLOCKED) | None (BLOCKED) | Read / Manage | Full Management | Secure Backend Server Only |
| **`public.submissions`** | None | Read own history (`user_id = auth.uid()`) | Read all | **Write Authority** (Insert/Update execution outcome) | Authoritative Evaluation Pipeline |
| **`public.leaderboard`** | None | Read all (Public Leaderboard) | Read all | **Write Authority** (Calculate scores/XP) | Authoritative Scoring Engine |
| **`public.payment_orders`**| None | Read own orders (`user_id = auth.uid()`) | Read all | **Write Authority** (Create orders & mark paid) | Razorpay Order Factory |
| **`public.payment_events`**| None | None (BLOCKED) | Read audit log | **Write Authority** (Webhook Ingestion) | Razorpay Signed Webhooks |
| **`public.entitlements`** | None | Read own entitlements (`user_id = auth.uid()`) | Read all | **Write Authority** (Activate / Revoke) | Backend Payment Verifier |
| **`public.audit_logs`** | None | None (BLOCKED) | Read audit log | **Write Authority** (Append-only) | Security & Audit Pipeline |

---

### 3. Database Security Hardening: Profile Roles & Submission Integrity

#### 3.1 Preventing Self-Promotion in Profiles
**Vulnerability Identified in Previous Proposal:** The previous policy `CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id)` permitted authenticated users to execute `UPDATE profiles SET role = 'admin'`, elevating their own privileges.

**Remediation Architecture (Multi-Layer Defense):**
1. **Decoupled Roles Table:** Security roles are removed from `public.profiles` and isolated in `public.user_roles`. End-users are granted **zero UPDATE privileges** on `public.user_roles`.
2. **Column-Level Grant Restrictions on Profiles:**
   ```sql
   REVOKE UPDATE ON public.profiles FROM authenticated;
   GRANT UPDATE (display_name, avatar_url, updated_at) ON public.profiles TO authenticated;
   ```
3. **Defensive Trigger Guard:** A `BEFORE UPDATE` trigger on `public.profiles` throws an exception if any attempt is made to mutate system-managed fields.

#### 3.2 Trusted Result-Persistence Model
**Vulnerability Identified in Previous Proposal:** The previous policy `CREATE POLICY "Users can insert own submissions" ON public.submissions FOR INSERT WITH CHECK (auth.uid() = user_id)` allowed students to submit arbitrary `status: 'SYNCED'` and `exploit_rate: 0` directly via the Supabase client, forging completion.

**Remediation Architecture:**
1. **Revoke Client Insert Rights:** Authenticated clients have **zero** INSERT, UPDATE, or DELETE privileges on `public.submissions` and `public.leaderboard`.
2. **Authoritative Backend Persistence:** Submissions are accepted exclusively by the cloud API (`POST /api/v1/submissions`). The API dispatches code to the isolated sandbox worker.
3. **Service-Role Finalization:** Only the authoritative evaluator writing with the backend `service_role` key can write to `public.submissions`, record test assertion passes, calculate exploit reduction, and increment `leaderboard` scores.

---

### 4. Authoritative Commercial Payment & Entitlement Pipeline

#### 4.1 Authoritative Order Model (`public.payment_orders`)
To prevent client-side price tampering or unanchored verification calls, every payment transaction begins with a server-created authoritative order:

```sql
-- Table: public.payment_orders
CREATE TABLE IF NOT EXISTS public.payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id TEXT UNIQUE NOT NULL, -- Razorpay order_id (e.g. order_DBJOWzybf0sJbb)
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL CHECK (plan_id IN ('specialist_monthly', 'lifetime_operator')),
    amount INTEGER NOT NULL CHECK (amount > 0), -- Amount in smallest currency unit (paise)
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'ATTEMPTED', 'PAID', 'FAILED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

#### 4.2 Authoritative Plan Catalogue
All product pricing is defined in an immutable server-side configuration table:

| Plan ID | Plan Name | Authoritative Price | Billing Period | Entitlement Key | Clearance Level |
|---|---|:---:|:---:|:---:|:---:|
| `free` | Guest Operator | ₹0 (Free) | Permanent | `free` | `GUEST` |
| `specialist_monthly` | Specialist Clearance | ₹999.00 (99900 paise) | 30 Days | `specialist_monthly` | `SPECIALIST` |
| `lifetime_operator` | Lifetime Master Clearance | ₹4,999.00 (499900 paise) | Lifetime (`expires_at = NULL`) | `lifetime_operator` | `SPECIALIST` |

> [!IMPORTANT]
> Client applications requesting `/api/v1/orders` supply only `plan_id`. The API looks up `amount` (99900 paise) and `currency` (`INR`) strictly from server configuration. Client-supplied amounts are ignored.

#### 4.3 End-to-End Payment Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as Operator / Student
    participant Client as payment.html (UI)
    participant API as Hosted Re-Sync API
    participant RZP as Razorpay Gateway (Cloud)
    participant DB as Supabase PostgreSQL

    User->>Client: Clicks "ACTIVATE SPECIALIST CLEARANCE"
    Client->>API: POST /api/v1/orders { plan_id: "specialist_monthly" }<br/>(Header: Authorization: Bearer <Supabase_JWT>)
    
    activate API
    API->>API: 1. Validate JWT session (extract req.user.id)
    API->>API: 2. Fetch authoritative price from PLAN_CATALOG (₹999 = 99900 paise)
    API->>RZP: POST https://api.razorpay.com/v1/orders<br/>{ amount: 99900, currency: "INR", notes: { user_id: req.user.id, plan_id: "specialist_monthly" } }
    RZP-->>API: 200 OK { id: "order_K7x9Z8w1", amount: 99900, currency: "INR", status: "created" }
    API->>DB: INSERT INTO payment_orders (order_id, user_id, plan_id, amount, status)<br/>VALUES ("order_K7x9Z8w1", req.user.id, "specialist_monthly", 99900, "CREATED")
    API-->>Client: 200 OK { order_id: "order_K7x9Z8w1", amount: 99900, currency: "INR", key_id: process.env.RAZORPAY_KEY_ID }
    deactivate API

    Client->>RZP: Open Razorpay Checkout Modal (SDK)
    User->>RZP: Enters Payment Credentials (UPI / NetBanking / Mock Card)
    
    par Path A: Synchronous Client Verification
        RZP-->>Client: Checkout Success Callback { razorpay_order_id, razorpay_payment_id, razorpay_signature }
        Client->>API: POST /api/client/verify-payment<br/>Headers: Authorization: Bearer <JWT><br/>Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }
        activate API
        API->>API: 1. Verify caller JWT matches order.user_id in DB
        API->>API: 2. crypto.timingSafeEqual(HMAC_SHA256(order_id + "|" + payment_id, KEY_SECRET), signature)
        API->>DB: BEGIN TRANSACTION;
        API->>DB: UPDATE payment_orders SET status = 'PAID' WHERE order_id = order_id AND status != 'PAID';
        API->>DB: INSERT INTO entitlements (user_id, plan_id, razorpay_order_id, razorpay_payment_id, expires_at, is_active)<br/>VALUES (user_id, 'specialist_monthly', order_id, payment_id, NOW() + INTERVAL '30 days', true)<br/>ON CONFLICT (razorpay_payment_id) DO NOTHING;
        API->>DB: COMMIT;
        API-->>Client: 200 OK { success: true, clearanceTier: "SPECIALIST" }
        deactivate API
    and Path B: Asynchronous Server-to-Server Webhook (Idempotent Fallback)
        RZP->>API: POST /api/client/webhook (Event: payment.captured)<br/>Headers: X-Razorpay-Signature<br/>Body: Raw JSON Payload Buffer
        activate API
        API->>API: 1. crypto.timingSafeEqual(HMAC_SHA256(rawBody, WEBHOOK_SECRET), X-Razorpay-Signature)
        API->>DB: INSERT INTO payment_events (event_id, event_type, payload, processed)<br/>VALUES (event.id, 'payment.captured', payload, false)<br/>ON CONFLICT (event_id) DO NOTHING;
        API->>DB: UPDATE payment_orders SET status = 'PAID' WHERE order_id = payload.order_id;
        API->>DB: INSERT INTO entitlements (user_id, plan_id, razorpay_order_id, razorpay_payment_id, expires_at, is_active)<br/>VALUES (payload.notes.user_id, payload.notes.plan_id, payload.order_id, payload.id, NOW() + INTERVAL '30 days', true)<br/>ON CONFLICT (razorpay_payment_id) DO UPDATE SET is_active = true;
        API->>DB: UPDATE payment_events SET processed = true WHERE event_id = event.id;
        API-->>RZP: 200 OK { received: true }
        deactivate API
    end
```

#### 4.4 Entitlement Expiry Rule (Resolving Nullable Lifetime Logic)
In PostgreSQL, comparing a nullable column via `NOW() < expires_at` evaluates to `NULL` (falsy) when `expires_at` is `NULL`. This would improperly lock out lifetime operators.

**Authoritative Entitlement Evaluation Rule:**
```sql
-- Function to evaluate active user clearance
CREATE OR REPLACE FUNCTION public.has_active_specialist_clearance(target_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.entitlements
        WHERE user_id = target_user_id
          AND is_active = true
          AND plan_id IN ('specialist_monthly', 'lifetime_operator')
          AND (expires_at IS NULL OR expires_at > timezone('utc'::text, now()))
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;
```

---

### 5. Production Database DDL Specification (`supabase/migrations/`)

The updated DDL integrates all security remediations:

```sql
-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE SCHEMA & HARDENED SECURITY POLICIES
-- Target: Supabase PostgreSQL 15+
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. Profiles Table (Public Identity)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE,
    display_name TEXT NOT NULL DEFAULT 'Operator',
    avatar_url TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public profiles viewable by authenticated users"
    ON public.profiles FOR SELECT TO authenticated USING (true);

-- End-users can update ONLY display_name and avatar_url
CREATE POLICY "Users can update own display profile"
    ON public.profiles FOR UPDATE TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_url, updated_at) ON public.profiles TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. User Roles Table (Isolated Security Boundaries)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'specialist', 'moderator', 'admin')),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    assigned_by UUID REFERENCES public.profiles(id)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own role"
    ON public.user_roles FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages all roles"
    ON public.user_roles FOR ALL TO service_role
    USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. Payment Orders Table (Authoritative Order Ledger)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL CHECK (plan_id IN ('specialist_monthly', 'lifetime_operator')),
    amount INTEGER NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'ATTEMPTED', 'PAID', 'FAILED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own payment orders"
    ON public.payment_orders FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages payment orders"
    ON public.payment_orders FOR ALL TO service_role
    USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. Entitlements Table (Commercial License State)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.entitlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL CHECK (plan_id IN ('free', 'specialist_monthly', 'lifetime_operator')),
    razorpay_order_id TEXT REFERENCES public.payment_orders(order_id),
    razorpay_payment_id TEXT UNIQUE,
    verified_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    expires_at TIMESTAMPTZ, -- NULL denotes permanent / lifetime access
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_entitlements_user_active
    ON public.entitlements(user_id, is_active, expires_at);

ALTER TABLE public.entitlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own entitlements"
    ON public.entitlements FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages entitlements"
    ON public.entitlements FOR ALL TO service_role
    USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 5. Submissions Table (Execution Ledger - Trusted Backend Only)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    challenge_id TEXT NOT NULL,
    language TEXT NOT NULL,
    code TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PASSED', 'FAILED', 'COMPILE_ERROR', 'TIMEOUT')),
    exploit_rate INTEGER NOT NULL DEFAULT 100 CHECK (exploit_rate >= 0 AND exploit_rate <= 100),
    tests_passed INTEGER NOT NULL DEFAULT 0,
    tests_total INTEGER NOT NULL DEFAULT 0,
    execution_time_ms INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_submissions_user_challenge
    ON public.submissions(user_id, challenge_id, created_at DESC);

ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own submission history"
    ON public.submissions FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

-- End-users have ZERO INSERT/UPDATE/DELETE permissions on submissions
CREATE POLICY "Service role records verified submissions"
    ON public.submissions FOR ALL TO service_role
    USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 6. Leaderboard Table (Authoritative Global Scoreboard)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leaderboard (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    total_xp INTEGER NOT NULL DEFAULT 0,
    challenges_solved INTEGER NOT NULL DEFAULT 0,
    avg_exploit_rate NUMERIC(5,2) NOT NULL DEFAULT 100.00,
    last_active_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_xp
    ON public.leaderboard(total_xp DESC, challenges_solved DESC);

ALTER TABLE public.leaderboard ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Leaderboard viewable by all authenticated users"
    ON public.leaderboard FOR SELECT TO authenticated USING (true);

CREATE POLICY "Service role updates leaderboard"
    ON public.leaderboard FOR ALL TO service_role
    USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 7. Payment Events Table (Raw Webhook Audit Log)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id TEXT UNIQUE NOT NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    processed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages webhook audit ledger"
    ON public.payment_events FOR ALL TO service_role
    USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 8. Auth Provisioning Hook (SECURITY DEFINER)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, username, display_name, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'user_name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'full_name', 'Operator'),
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'user')
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

---

### 6. Safe Migration Governance & Disaster Recovery

#### 6.1 Elimination of Destructive Rollback Assumption
> [!CAUTION]
> The previous proposal's down-migration script (`DROP TABLE ... CASCADE`) is **unacceptable for production operations**. Executing `DROP TABLE CASCADE` destroys user profiles, payment ledgers, active subscriptions, and submission histories irrecoverably.

#### 6.2 Forward-Only Migration Standard
Re-Sync enforces a **Forward-Only Database Migration Standard**:
1. **Never Drop in Production:** Schema modifications are additive. Deprecated columns are first marked nullable, then unreferenced by application code, and removed only after two release cycles.
2. **Versioned SQL Tracking:** All schema changes must be submitted as immutable migration files in `supabase/migrations/` named `YYYYMMDDHHMMSS_<description>.sql`.
3. **CI Migration Gate:** Every pull request executes `supabase db reset` against a local ephemeral PostgreSQL container to verify clean creation, index generation, and RLS constraint integrity.
4. **Roll-Forward Emergency Fixes:** If a migration introduces a bug, an emergency hotfix migration (e.g. `20261014000001_fix_entitlement_index.sql`) is applied forward.

#### 6.3 Recovery Objectives & Procedures:
- **Recovery Point Objective (RPO):**
  - *Default Supabase Pro ($25/mo):* Daily snapshot backup (RPO ≤ 24 hours).
  - *Enterprise WAL Point-in-Time Recovery (PITR add-on: $100/mo):* Continuous write-ahead logging (RPO ≤ 1 minute).
  - *Target Decision:* For pre-launch and early indie operations, daily backups supplemented by an automated hourly `pg_dump` cron to S3 provides an effective **RPO < 1 Hour** without incurring enterprise add-on costs.
- **Recovery Time Objective (RTO):** **< 15 Minutes.** Schema can be stood up from clean SQL migrations and hydrated from latest backup in under 15 minutes.

---

### 7. GDPR Article 17 Data Erasure Workflow

The endpoint `DELETE /api/client/account` executes an authenticated, cascading purge:

```mermaid
sequenceDiagram
    autonumber
    actor User as Operator
    participant Profile as profile.html (UI)
    participant API as Hosted API (/api/client/account)
    participant DB as Supabase PostgreSQL
    participant Auth as Supabase Auth Admin

    User->>Profile: Types 'DELETE' & clicks Confirm
    Profile->>API: DELETE /api/client/account<br/>(Header: Bearer <Supabase_JWT>)
    
    activate API
    API->>API: Verify caller identity (user_id = req.user.id)
    API->>DB: DELETE FROM submissions WHERE user_id = user_id
    API->>DB: DELETE FROM payment_orders WHERE user_id = user_id
    API->>DB: DELETE FROM entitlements WHERE user_id = user_id
    API->>DB: DELETE FROM user_roles WHERE user_id = user_id
    API->>DB: DELETE FROM profiles WHERE id = user_id
    API->>Auth: supabaseAdmin.auth.admin.deleteUser(user_id)
    Auth-->>API: 200 OK (User purged from auth.users)
    API-->>Profile: 200 OK { success: true, message: "Account purged" }
    deactivate API

    Profile->>Profile: Clear localStorage (resync_*)
    Profile->>User: Redirect to init.html with confirmation notification
```

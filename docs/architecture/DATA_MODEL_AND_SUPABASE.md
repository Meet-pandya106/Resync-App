# Re-Sync Data Model & Supabase Architecture

## 1. Overview & Data Philosophy

Re-Sync utilizes **Supabase** (PostgreSQL 15 and GoTrue Authentication) for cloud identity, authorization roles, subscription entitlements, and financial event ledgers. The data architecture is designed around:
1. **Stateless Identity Linking:** User records in the application reference `auth.users(id)` via UUID foreign keys.
2. **Declarative Row Level Security (RLS):** All user-facing tables enable RLS, restricting access to authenticated users matching their own `auth.uid()`.
3. **Monotonic Audit Trails:** High-risk actions (role modifications, payment webhooks, administrative logins) are recorded in append-only event ledgers.

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "has profile"
    AUTH_USERS ||--o| USER_ROLES : "assigned role"
    AUTH_USERS ||--o{ PAYMENT_ORDERS : "creates"
    AUTH_USERS ||--o{ ENTITLEMENTS : "holds"
    AUTH_USERS ||--o{ AUDIT_LOGS : "acts as"
    PAYMENT_ORDERS ||--o{ PAYMENT_EVENTS : "reconciles"

    AUTH_USERS {
        UUID id PK
        string email
        timestamptz created_at
    }

    PROFILES {
        UUID id PK, FK
        string full_name
        string username
        string role
        timestamptz updated_at
    }

    USER_ROLES {
        UUID user_id PK, FK
        string role
        timestamptz updated_at
    }

    PAYMENT_ORDERS {
        UUID id PK
        string order_id UK
        UUID user_id FK
        string plan_id
        integer amount
        string currency
        string status
        timestamptz created_at
        timestamptz updated_at
    }

    ENTITLEMENTS {
        UUID id PK
        UUID user_id FK
        string plan_id
        string razorpay_order_id
        string razorpay_payment_id
        boolean is_active
        timestamptz verified_at
        timestamptz expires_at
    }

    PAYMENT_EVENTS {
        UUID id PK
        string event_id UK
        string event_type
        jsonb payload
        timestamptz created_at
    }

    AUDIT_LOGS {
        UUID id PK
        UUID actor_id FK
        string actor_role
        string action
        string outcome
        string reason
        string ip_address
        jsonb metadata
        timestamptz created_at
    }
```

---

## 3. Database Table Definitions & Schemas

### 3.1 `public.profiles`
Stores extended user profile information linked directly to the GoTrue auth user.
- `id` (`UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`): User identifier.
- `full_name` (`TEXT`): User display name.
- `username` (`TEXT UNIQUE`): Unique public handle.
- `role` (`TEXT DEFAULT 'user' CHECK (role IN ('user', 'specialist', 'admin'))`): User authorization tier.
- `updated_at` (`TIMESTAMPTZ DEFAULT timezone('utc'::text, now())`): Last update timestamp.

### 3.2 `public.user_roles`
Authoritative role assignment ledger evaluated by administrative guards (`src/admin/guard.js`).
- `user_id` (`UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`): Target user.
- `role` (`TEXT NOT NULL CHECK (role IN ('user', 'specialist', 'admin'))`): Effective role.
- `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`): Modification timestamp.

### 3.3 `public.payment_orders`
Authoritative ledger of payment orders created through the Razorpay gateway.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`): Internal ledger identifier.
- `order_id` (`TEXT UNIQUE NOT NULL`): Razorpay gateway order identifier (e.g. `order_P1a2B3c4D5e6F7`).
- `user_id` (`UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`): Owner user account.
- `plan_id` (`TEXT NOT NULL CHECK (plan_id IN ('specialist_monthly', 'lifetime_operator'))`): Target plan.
- `amount` (`INTEGER NOT NULL`): Order amount in paise (e.g., 99900 for ₹999).
- `currency` (`TEXT NOT NULL DEFAULT 'INR'`): ISO currency code.
- `status` (`TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'attempted', 'paid', 'failed'))`): Monotonic order status.
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`): Creation time.
- `updated_at` (`TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`): Last transition time.

### 3.4 `public.entitlements`
Records active subscriptions, scenario tier access, and validity periods.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`): Entitlement record ID.
- `user_id` (`UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`): Entitled user.
- `plan_id` (`TEXT NOT NULL`): Active plan identifier.
- `razorpay_order_id` (`TEXT`): Order reference.
- `razorpay_payment_id` (`TEXT`): Payment capture reference.
- `is_active` (`BOOLEAN NOT NULL DEFAULT true`): Entitlement active state.
- `verified_at` (`TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`): Verification timestamp.
- `expires_at` (`TIMESTAMPTZ NOT NULL`): Expiration timestamp (typically 30 days from verification).
- *Constraint:* `UNIQUE (user_id, plan_id)` enforces single active record per plan per user.

### 3.5 `public.payment_events`
Deduplicating webhook ledger ensuring idempotency across Razorpay webhook callbacks.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`): Event ID.
- `event_id` (`TEXT UNIQUE NOT NULL`): Razorpay webhook event ID (`event_<id>`).
- `event_type` (`TEXT NOT NULL`): Webhook event name (e.g., `payment.captured`, `order.paid`).
- `payload` (`JSONB NOT NULL`): Raw webhook body payload.
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`): Ingestion timestamp.

### 3.6 `public.admin_audit_logs`
Append-only governance trail logging administrative requests and MFA challenges.
- `id` (`UUID PRIMARY KEY DEFAULT gen_random_uuid()`): Audit log ID.
- `actor_id` (`UUID NOT NULL REFERENCES auth.users(id)`): Admin user executing the action.
- `actor_role` (`TEXT NOT NULL`): Recorded role at invocation time.
- `action` (`TEXT NOT NULL`): Action string (e.g., `admin.metrics_viewed`, `admin.mfa_required`).
- `outcome` (`TEXT NOT NULL CHECK (outcome IN ('allowed', 'denied', 'error'))`): Security outcome.
- `reason` (`TEXT`): Rejection or acceptance reason.
- `ip_address` (`TEXT`): Client IP address.
- `metadata` (`JSONB`): Request route, method, and session assurance level.
- `created_at` (`TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())`): Event timestamp.

---

## 4. Row Level Security (RLS) Policy Declarations

Every migration strictly enforces PostgreSQL Row Level Security:

```sql
-- Example: payment_orders RLS enforcement
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own orders"
    ON public.payment_orders FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role has full access to orders"
    ON public.payment_orders FOR ALL
    TO service_role
    USING (true);
```

```sql
-- Example: entitlements RLS enforcement
ALTER TABLE public.entitlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own entitlements"
    ON public.entitlements FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);
```

---

## 5. Migration Execution Order

Migrations in `supabase/migrations/` follow strict timestamped ordering:

| Sequence | Migration File | Primary Functional Scope |
| :---: | :--- | :--- |
| **01** | `20261014000000_core_schema.sql` | Core tables (`profiles`, `entitlements`, initial triggers) |
| **02** | `20261014010000_security_hardening.sql` | Authoritative `payment_orders` ledger with `user_id NOT NULL` constraint |
| **03** | `20261015000000_auth_mfa_hardening.sql` | Search path security hardening (`search_path = public`) on auth functions |
| **04** | `20261016000000_admin_panel.sql` | `user_roles` table, initial admin audit logs, and metrics functions |
| **05** | `20261016010000_admin_panel_fixes.sql` | Foreign key updates and role assignment constraints |
| **06** | `20261016020000_architect_tier_chat.sql` | AI chatbot rate limiters and session storage schema |
| **07** | `20261017000000_payment_entitlements_email.sql` | Transactional email queues and receipt dispatch tracking |
| **08** | `20261017010000_admin_hardening_governance.sql` | AAL2 MFA audit logging and immutable log enforcement |
| **09** | `20261018000000_payment_verification_hardening.sql` | Webhook idempotency ledger (`payment_events`) |
| **10** | `20261019000000_subscription_lifecycle.sql` | Expiration checking triggers and renewal handlers |

---

## 6. Evidentiary Boundary & Testing Disclosures

> [!IMPORTANT]
> **DATABASE TESTING LIMITATIONS:**  
> - **Migration Syntax vs. Remote Deployment:** The table structures, foreign keys, and RLS policies documented above are derived directly from the SQL files in `supabase/migrations/`. 
> - **Mocked Test Harnesses:** Automated unit and security tests in `test/*.test.js` (including `test/pentagi-assessment.test.js`) mock `@supabase/supabase-js` calls using in-memory Jest objects.
> - **Live PostgreSQL RLS Unverified:** Dynamic enforcement of PostgreSQL Row Level Security on a live remote Supabase cloud cluster was **not tested**. The assessment verified application-layer authorization checks in `src/server.js` and `src/admin/guard.js`.

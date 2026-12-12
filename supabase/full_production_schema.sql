-- ==============================================================================
-- RE-SYNC UNIFIED PRODUCTION DATABASE SETUP SCRIPT
-- Project: Re-Sync (uelikouhbyiflbohnyrv)
-- Instructions: Paste this entire script into Supabase SQL Editor and click RUN.
-- ==============================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 2. Profiles Table
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE,
    display_name TEXT,
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'specialist', 'moderator', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Ensure all columns exist even if profiles table was created in an earlier version
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'Public profiles are viewable by authenticated users') THEN
        CREATE POLICY "Public profiles are viewable by authenticated users"
            ON public.profiles FOR SELECT
            TO authenticated
            USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'Users can update own profile metadata') THEN
        CREATE POLICY "Users can update own profile metadata"
            ON public.profiles FOR UPDATE
            TO authenticated
            USING (auth.uid() = id)
            WITH CHECK (auth.uid() = id);
    END IF;
END $$;

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_url, updated_at) ON public.profiles TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. Isolated User Roles Table (FIND-AUTH-001)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'specialist', 'moderator', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_roles' AND policyname = 'Users can view own role') THEN
        CREATE POLICY "Users can view own role"
            ON public.user_roles FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'user_roles' AND policyname = 'Service role manages roles') THEN
        CREATE POLICY "Service role manages roles"
            ON public.user_roles FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- Migrate any existing roles from profiles
INSERT INTO public.user_roles (user_id, role)
SELECT id, role FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 4. Entitlements Table (FIND-COMM-002)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.entitlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL CHECK (plan_id IN ('free', 'specialist_monthly', 'architect_monthly', 'lifetime_operator')),
    razorpay_order_id TEXT,
    razorpay_payment_id TEXT UNIQUE,
    verified_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.entitlements ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());
ALTER TABLE public.entitlements ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());

CREATE INDEX IF NOT EXISTS idx_entitlements_user_active
    ON public.entitlements(user_id, is_active, expires_at);

ALTER TABLE public.entitlements ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'entitlements' AND policyname = 'Users can view own entitlements') THEN
        CREATE POLICY "Users can view own entitlements"
            ON public.entitlements FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'entitlements' AND policyname = 'Service role full management on entitlements') THEN
        CREATE POLICY "Service role full management on entitlements"
            ON public.entitlements FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- Helper Function: has_active_entitlement
CREATE OR REPLACE FUNCTION public.has_active_entitlement(p_user_id UUID, p_plan_id TEXT)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.entitlements
        WHERE user_id = p_user_id
          AND plan_id = p_plan_id
          AND is_active = true
          AND (expires_at IS NULL OR expires_at > timezone('utc'::text, now()))
    );
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. Payment Orders Table (FIND-COMM-003)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL CHECK (plan_id IN ('specialist_monthly', 'architect_monthly', 'lifetime_operator')),
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'attempted', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_order_id ON public.payment_orders(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user_status ON public.payment_orders(user_id, status);

ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_orders' AND policyname = 'Users can view own orders') THEN
        CREATE POLICY "Users can view own orders"
            ON public.payment_orders FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_orders' AND policyname = 'Service role manages payment orders') THEN
        CREATE POLICY "Service role manages payment orders"
            ON public.payment_orders FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 6. Submissions Table (Node Behavioral Verification History)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    scenario_id TEXT NOT NULL,
    node_id TEXT NOT NULL,
    language TEXT NOT NULL,
    code TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('SYNCED', 'FAILED', 'UNSYNC')),
    exploit_rate INTEGER NOT NULL DEFAULT 0 CHECK (exploit_rate >= 0 AND exploit_rate <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_submissions_user_scenario
    ON public.submissions(user_id, scenario_id, node_id);

ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'submissions' AND policyname = 'Users can view own submissions') THEN
        CREATE POLICY "Users can view own submissions"
            ON public.submissions FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'submissions' AND policyname = 'Service role manages submissions') THEN
        CREATE POLICY "Service role manages submissions"
            ON public.submissions FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 7. Leaderboard Table
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leaderboard (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    score INTEGER NOT NULL DEFAULT 0,
    nodes_completed INTEGER NOT NULL DEFAULT 0,
    avg_security_rating INTEGER NOT NULL DEFAULT 100,
    last_sync_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_score
    ON public.leaderboard(score DESC, nodes_completed DESC);

ALTER TABLE public.leaderboard ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leaderboard' AND policyname = 'Leaderboard viewable by all authenticated users') THEN
        CREATE POLICY "Leaderboard viewable by all authenticated users"
            ON public.leaderboard FOR SELECT
            TO authenticated
            USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'leaderboard' AND policyname = 'Service role manages leaderboard') THEN
        CREATE POLICY "Service role manages leaderboard"
            ON public.leaderboard FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 8. Append-Only Security & Authentication Audit Log (Phase 6)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auth_security_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL CHECK (event_type IN (
        'user_registered',
        'login_password',
        'login_oauth',
        'login_mfa_challenge',
        'mfa_factor_enrolled',
        'mfa_factor_verified',
        'mfa_factor_unenrolled',
        'password_reset_requested',
        'password_reset_completed',
        'role_elevated',
        'role_demoted',
        'unauthorized_admin_attempt',
        'session_revoked'
    )),
    severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_event 
    ON public.auth_security_audit_log(user_id, event_type, created_at DESC);

ALTER TABLE public.auth_security_audit_log ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'auth_security_audit_log' AND policyname = 'Users can view own audit logs') THEN
        CREATE POLICY "Users can view own audit logs"
            ON public.auth_security_audit_log FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'auth_security_audit_log' AND policyname = 'Service role manages audit logs') THEN
        CREATE POLICY "Service role manages audit logs"
            ON public.auth_security_audit_log FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.auth_security_audit_log FROM authenticated, anon;

-- ------------------------------------------------------------------------------
-- 9. Hardened handle_new_user() Trigger Hook
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO public.profiles (id, username, display_name, avatar_url, role)
    VALUES (
        NEW.id,
        COALESCE(
            NEW.raw_user_meta_data->>'user_name', 
            NEW.raw_user_meta_data->>'preferred_username', 
            split_part(NEW.email, '@', 1)
        ),
        COALESCE(
            NEW.raw_user_meta_data->>'full_name', 
            NEW.raw_user_meta_data->>'name', 
            'Operator'
        ),
        COALESCE(
            NEW.raw_user_meta_data->>'avatar_url', 
            NEW.raw_user_meta_data->>'picture', 
            ''
        ),
        'user'
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'user')
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 10. Role Change Audit Trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_user_role_change()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
    IF (TG_OP = 'UPDATE' AND OLD.role IS DISTINCT FROM NEW.role) THEN
        INSERT INTO public.auth_security_audit_log (
            user_id,
            event_type,
            severity,
            details
        ) VALUES (
            NEW.user_id,
            CASE 
                WHEN NEW.role = 'admin' THEN 'role_elevated'
                ELSE 'role_demoted'
            END,
            'warning',
            jsonb_build_object(
                'old_role', OLD.role,
                'new_role', NEW.role,
                'changed_by', auth.uid()
            )
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_user_role_change ON public.user_roles;
CREATE TRIGGER trg_audit_user_role_change
    AFTER UPDATE ON public.user_roles
    FOR EACH ROW EXECUTE FUNCTION public.audit_user_role_change();

-- ------------------------------------------------------------------------------
-- 11. Append-Only Admin Audit Ledger (public.admin_audit_events)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    actor_id UUID,
    actor_role TEXT,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    outcome TEXT NOT NULL CHECK (outcome IN ('success', 'denied', 'failure')),
    reason TEXT,
    request_id TEXT,
    ip_trunc TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    CONSTRAINT chk_admin_audit_metadata_size CHECK (pg_column_size(metadata) < 4096)
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_occurred 
    ON public.admin_audit_events(occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_actor_occurred
    ON public.admin_audit_events(actor_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_action_occurred
    ON public.admin_audit_events(action, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_target
    ON public.admin_audit_events(target_type, target_id);

ALTER TABLE public.admin_audit_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_audit_events FROM authenticated, anon, public;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'admin_audit_events' AND policyname = 'Service role manages admin audit events') THEN
        CREATE POLICY "Service role manages admin audit events"
            ON public.admin_audit_events FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.prevent_admin_audit_tampering()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'CRITICAL: admin_audit_events is an immutable append-only ledger. Updates and deletions are strictly forbidden.';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_admin_audit_tampering ON public.admin_audit_events;
CREATE TRIGGER trg_prevent_admin_audit_tampering
    BEFORE UPDATE OR DELETE ON public.admin_audit_events
    FOR EACH ROW EXECUTE FUNCTION public.prevent_admin_audit_tampering();

-- ------------------------------------------------------------------------------
-- 12. Challenge Metadata Drafts Table (public.challenge_drafts)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.challenge_drafts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challenge_id TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'validated', 'archived')),
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_challenge_draft_revision UNIQUE (challenge_id, revision),
    CONSTRAINT chk_challenge_draft_fields_size CHECK (pg_column_size(fields) < 65536)
);

CREATE INDEX IF NOT EXISTS idx_challenge_drafts_id_rev 
    ON public.challenge_drafts(challenge_id, revision DESC);

ALTER TABLE public.challenge_drafts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.challenge_drafts FROM authenticated, anon, public;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'challenge_drafts' AND policyname = 'Service role manages challenge drafts') THEN
        CREATE POLICY "Service role manages challenge drafts"
            ON public.challenge_drafts FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 13. Extended Payment Orders Status Constraint & Indexes
-- ------------------------------------------------------------------------------
ALTER TABLE public.payment_orders DROP CONSTRAINT IF EXISTS payment_orders_status_check;
ALTER TABLE public.payment_orders ADD CONSTRAINT payment_orders_status_check
    CHECK (status IN ('created', 'attempted', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded'));

CREATE INDEX IF NOT EXISTS idx_payment_orders_order_id ON public.payment_orders(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user_status ON public.payment_orders(user_id, status);

-- ------------------------------------------------------------------------------
-- 14. Atomic Unique Constraint on Entitlements (user_id, plan_id)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'entitlements_user_plan_unique'
    ) THEN
        ALTER TABLE public.entitlements 
        ADD CONSTRAINT entitlements_user_plan_unique UNIQUE (user_id, plan_id);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 15. Transactional Email Outbox Ledger (public.email_outbox)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key TEXT UNIQUE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    order_id TEXT,
    email_type TEXT NOT NULL CHECK (email_type IN ('purchase_receipt', 'payment_failed', 'plan_activated', 'security_alert')),
    recipient_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'permanent_failure')),
    attempts INTEGER NOT NULL DEFAULT 0,
    last_attempt_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_user ON public.email_outbox(user_id);
CREATE INDEX IF NOT EXISTS idx_email_outbox_status ON public.email_outbox(status);
CREATE INDEX IF NOT EXISTS idx_email_outbox_order ON public.email_outbox(order_id);

ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'email_outbox' AND policyname = 'Users can view own email outbox records') THEN
        CREATE POLICY "Users can view own email outbox records"
            ON public.email_outbox FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'email_outbox' AND policyname = 'Service role full management on email_outbox') THEN
        CREATE POLICY "Service role full management on email_outbox"
            ON public.email_outbox FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 16. Concurrency-Safe admin_set_user_role RPC (Advisory Serialization Lock)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_user_role(
    p_actor UUID,
    p_target UUID,
    p_new_role TEXT,
    p_reason TEXT,
    p_request_id TEXT
)
RETURNS JSONB
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
DECLARE
    v_old_role TEXT;
    v_admin_count INTEGER;
    v_audit_id UUID;
    v_has_totp BOOLEAN;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('admin_role_governance_lock'));

    IF p_new_role NOT IN ('user', 'specialist', 'moderator', 'admin') THEN
        RAISE EXCEPTION 'INVALID_ROLE: Role must be user, specialist, moderator, or admin';
    END IF;

    IF p_actor = p_target THEN
        RAISE EXCEPTION 'SELF_MODIFICATION_FORBIDDEN: Administrators cannot alter their own administrative role';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = p_actor AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'ACTOR_NOT_ADMIN: The actor performing this role change is not an active administrator';
    END IF;

    SELECT role INTO v_old_role 
    FROM public.user_roles 
    WHERE user_id = p_target;

    IF v_old_role IS NULL THEN
        RAISE EXCEPTION 'USER_NOT_FOUND: Target user does not possess a role record';
    END IF;

    IF p_new_role = 'admin' AND v_old_role <> 'admin' THEN
        SELECT EXISTS (
            SELECT 1 FROM auth.mfa_factors
            WHERE user_id = p_target
              AND factor_type = 'totp'
              AND status = 'verified'
        ) INTO v_has_totp;

        IF NOT v_has_totp THEN
            RAISE EXCEPTION 'TARGET_MFA_NOT_ENROLLED: Target user must possess an enrolled and verified TOTP factor before receiving administrator privileges';
        END IF;
    END IF;

    IF v_old_role = 'admin' AND p_new_role <> 'admin' THEN
        PERFORM 1 FROM public.user_roles WHERE role = 'admin' FOR UPDATE;

        SELECT COUNT(*) INTO v_admin_count
        FROM public.user_roles
        WHERE role = 'admin';

        IF v_admin_count <= 1 THEN
            RAISE EXCEPTION 'LAST_ADMIN_PROTECTION: Cannot demote the last remaining administrator in the system';
        END IF;
    END IF;

    UPDATE public.user_roles
    SET role = p_new_role, updated_at = timezone('utc'::text, now())
    WHERE user_id = p_target;

    UPDATE public.profiles
    SET role = p_new_role, updated_at = timezone('utc'::text, now())
    WHERE id = p_target;

    INSERT INTO public.admin_audit_events (
        actor_id,
        actor_role,
        action,
        target_type,
        target_id,
        outcome,
        reason,
        request_id,
        metadata
    ) VALUES (
        p_actor,
        'admin',
        'user.role_change',
        'user',
        p_target::text,
        'success',
        p_reason,
        p_request_id,
        jsonb_build_object('old_role', v_old_role, 'new_role', p_new_role)
    ) RETURNING id INTO v_audit_id;

    RETURN jsonb_build_object(
        'success', true,
        'user_id', p_target,
        'old_role', v_old_role,
        'new_role', p_new_role,
        'audit_id', v_audit_id
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- 17. Dual-Control Approval Requests Ledger (public.admin_approval_requests)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_type TEXT NOT NULL CHECK (action_type IN (
        'role_promotion',
        'manual_entitlement',
        'pricing_change',
        'refund_issuance',
        'bulk_suspension',
        'challenge_release',
        'policy_override'
    )),
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    proposed_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    payload_hash TEXT NOT NULL,
    reason TEXT NOT NULL,
    requester_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    approver_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
        'pending',
        'approved',
        'rejected',
        'expired',
        'executed',
        'failed'
    )),
    decision_reason TEXT,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (timezone('utc'::text, now()) + INTERVAL '24 hours'),
    decided_at TIMESTAMPTZ,
    executed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_different_actors CHECK (approver_id IS NULL OR approver_id <> requester_id)
);

CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON public.admin_approval_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_requests_requester ON public.admin_approval_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_action ON public.admin_approval_requests(action_type, target_id);

ALTER TABLE public.admin_approval_requests ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'admin_approval_requests' AND policyname = 'Service role full management on admin_approval_requests') THEN
        CREATE POLICY "Service role full management on admin_approval_requests"
            ON public.admin_approval_requests FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 18. Operational & Security Incidents Tracker (public.admin_incidents)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    severity TEXT NOT NULL CHECK (severity IN ('P0_CRITICAL', 'P1_HIGH', 'P2_MEDIUM', 'P3_LOW')),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'investigating', 'mitigated', 'resolved', 'closed')),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    affected_subsystem TEXT NOT NULL,
    assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    related_event_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    resolution_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_admin_incidents_status_sev ON public.admin_incidents(status, severity);
CREATE INDEX IF NOT EXISTS idx_admin_incidents_created ON public.admin_incidents(created_at DESC);

ALTER TABLE public.admin_incidents ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'admin_incidents' AND policyname = 'Service role full management on admin_incidents') THEN
        CREATE POLICY "Service role full management on admin_incidents"
            ON public.admin_incidents FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 19. Challenge Release Governance & Rollback History (public.challenge_releases)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.challenge_releases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challenge_id TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    content_hash TEXT NOT NULL,
    manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
    released_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    approval_request_id UUID REFERENCES public.admin_approval_requests(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'rolled_back')),
    rollback_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_challenge_version UNIQUE (challenge_id, version)
);

CREATE INDEX IF NOT EXISTS idx_challenge_releases_id_ver ON public.challenge_releases(challenge_id, version DESC);

ALTER TABLE public.challenge_releases ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'challenge_releases' AND policyname = 'Service role full management on challenge_releases') THEN
        CREATE POLICY "Service role full management on challenge_releases"
            ON public.challenge_releases FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 20. Granular Admin Operator Capabilities Model (public.admin_operator_capabilities)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_operator_capabilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    operator_role TEXT NOT NULL DEFAULT 'admin' CHECK (operator_role IN (
        'super_admin',
        'security_admin',
        'billing_operator',
        'support_operator',
        'content_operator',
        'release_manager',
        'auditor',
        'admin'
    )),
    capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
    granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_operator_capability UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_operator_capabilities_role ON public.admin_operator_capabilities(operator_role);

ALTER TABLE public.admin_operator_capabilities ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'admin_operator_capabilities' AND policyname = 'Service role full management on admin_operator_capabilities') THEN
        CREATE POLICY "Service role full management on admin_operator_capabilities"
            ON public.admin_operator_capabilities FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 21. Webhook Payment Events Ledger (public.payment_events)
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

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payment_events' AND policyname = 'Service role manages webhook events') THEN
        CREATE POLICY "Service role manages webhook events"
            ON public.payment_events FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 22. Recurring Subscriptions Lifecycle & Entitlement Linkage (public.subscriptions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL,
    tier TEXT NOT NULL CHECK (tier IN ('SPECIALIST', 'ARCHITECT', 'PREMIUM')),
    cadence TEXT NOT NULL CHECK (cadence IN ('weekly', 'monthly', 'annual')),
    provider_plan_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN (
        'created',
        'authenticated',
        'active',
        'pending',
        'halted',
        'cancel_scheduled',
        'cancelled',
        'completed',
        'expired'
    )),
    provider_status TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    current_start TIMESTAMPTZ,
    current_end TIMESTAMPTZ,
    charge_at TIMESTAMPTZ,
    cancel_at_cycle_end BOOLEAN NOT NULL DEFAULT false,
    cancelled_at TIMESTAMPTZ,
    pending_plan_id TEXT,
    pending_cadence TEXT CHECK (pending_cadence IS NULL OR pending_cadence IN ('weekly', 'monthly', 'annual')),
    pending_effective_at TIMESTAMPTZ,
    pending_change_status TEXT NOT NULL DEFAULT 'none' CHECK (pending_change_status IN ('none', 'scheduled', 'in_progress', 'cancelled')),
    version INTEGER NOT NULL DEFAULT 1,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_period_validity CHECK (current_start IS NULL OR current_end IS NULL OR current_start <= current_end)
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status ON public.subscriptions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_sub_id ON public.subscriptions(subscription_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_current_end ON public.subscriptions(current_end) WHERE status IN ('active', 'cancel_scheduled');
CREATE INDEX IF NOT EXISTS idx_subscriptions_pending_change ON public.subscriptions(pending_change_status, pending_effective_at) WHERE pending_change_status = 'scheduled';

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_single_active_user_tier
    ON public.subscriptions(user_id, tier)
    WHERE status IN ('authenticated', 'active', 'pending', 'cancel_scheduled');

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'entitlements_user_plan_unique'
    ) THEN
        ALTER TABLE public.entitlements
            ADD CONSTRAINT entitlements_user_plan_unique UNIQUE (user_id, plan_id);
    END IF;
EXCEPTION
    WHEN duplicate_table THEN NULL;
    WHEN others THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_entitlements_user_plan ON public.entitlements(user_id, plan_id);

DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'entitlements'
          AND column_name = 'subscription_id'
    ) THEN
        ALTER TABLE public.entitlements ADD COLUMN subscription_id TEXT;
        CREATE INDEX IF NOT EXISTS idx_entitlements_subscription_id ON public.entitlements(subscription_id);
    END IF;
END $$;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'subscriptions' AND policyname = 'Users can view own subscriptions') THEN
        CREATE POLICY "Users can view own subscriptions"
            ON public.subscriptions FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'subscriptions' AND policyname = 'Service role full management on subscriptions') THEN
        CREATE POLICY "Service role full management on subscriptions"
            ON public.subscriptions FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.has_active_subscription(p_user_id UUID, p_tier TEXT)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.subscriptions
        WHERE user_id = p_user_id
          AND tier = p_tier
          AND status IN ('active', 'cancel_scheduled')
          AND (current_end IS NULL OR current_end > timezone('utc'::text, now()))
    );
END;
$$;



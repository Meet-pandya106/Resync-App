-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE: ADMIN PANEL INFRASTRUCTURE & IMMUTABLE AUDIT
-- Version: 20261016000000
-- Description: Forward Migration: 
--              1. Append-Only Admin Audit Ledger (public.admin_audit_events)
--              2. Immutability Trigger Guard (Anti-tamper UPDATE/DELETE prevention)
--              3. Challenge Metadata Drafts Table (public.challenge_drafts)
--              4. Atomic Admin RPCs with Transactional Invariants (Role & Entitlement)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Append-Only Admin Audit Ledger (public.admin_audit_events)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    actor_id UUID, -- Plain UUID without FK cascade: preserved permanently even if user is deleted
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

-- Security Principle: Zero access for untrusted clients; service_role manages via backend
REVOKE ALL ON public.admin_audit_events FROM authenticated, anon, public;

CREATE POLICY "Service role manages admin audit events"
    ON public.admin_audit_events FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 2. Immutability Trigger Guard (Anti-tamper: No UPDATE or DELETE permitted)
-- ------------------------------------------------------------------------------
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
-- 3. Challenge Metadata Drafts Table (public.challenge_drafts)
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

CREATE POLICY "Service role manages challenge drafts"
    ON public.challenge_drafts FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. Atomic Admin RPCs (Enforcing Invariants & Atomic Audit at DB Level)
-- ------------------------------------------------------------------------------

-- Atomic Role Mutation with Last-Admin and Self-Change Protection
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
BEGIN
    -- Validation: Allowed role values
    IF p_new_role NOT IN ('user', 'specialist', 'moderator', 'admin') THEN
        RAISE EXCEPTION 'INVALID_ROLE: Role must be user, specialist, moderator, or admin';
    END IF;

    -- Invariant: Self-change forbidden
    IF p_actor = p_target THEN
        RAISE EXCEPTION 'SELF_MODIFICATION_FORBIDDEN: Administrators cannot alter their own administrative role';
    END IF;

    -- Fetch existing target role
    SELECT role INTO v_old_role 
    FROM public.user_roles 
    WHERE user_id = p_target;

    IF v_old_role IS NULL THEN
        RAISE EXCEPTION 'USER_NOT_FOUND: Target user does not possess a role record';
    END IF;

    -- Invariant: Last-admin demotion prevention (concurrency-safe via row lock)
    IF v_old_role = 'admin' AND p_new_role <> 'admin' THEN
        SELECT COUNT(*) INTO v_admin_count
        FROM public.user_roles
        WHERE role = 'admin'
        FOR UPDATE;

        IF v_admin_count <= 1 THEN
            RAISE EXCEPTION 'LAST_ADMIN_PROTECTION: Cannot demote the last remaining administrator in the system';
        END IF;
    END IF;

    -- Execute role update
    UPDATE public.user_roles
    SET role = p_new_role, updated_at = timezone('utc'::text, now())
    WHERE user_id = p_target;

    -- Atomic Audit Log Insertion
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

-- Atomic Entitlement Mutation with Transactional Audit
CREATE OR REPLACE FUNCTION public.admin_set_user_entitlement(
    p_actor UUID,
    p_target UUID,
    p_plan_id TEXT,
    p_is_active BOOLEAN,
    p_expires_at TIMESTAMPTZ,
    p_reason TEXT,
    p_request_id TEXT
)
RETURNS JSONB
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
DECLARE
    v_audit_id UUID;
BEGIN
    IF p_plan_id NOT IN ('specialist_monthly', 'lifetime_operator') THEN
        RAISE EXCEPTION 'INVALID_PLAN: Plan must be specialist_monthly or lifetime_operator';
    END IF;

    -- Upsert entitlement
    INSERT INTO public.entitlements (
        user_id,
        plan_id,
        is_active,
        expires_at,
        created_at,
        updated_at
    ) VALUES (
        p_target,
        p_plan_id,
        p_is_active,
        p_expires_at,
        timezone('utc'::text, now()),
        timezone('utc'::text, now())
    )
    ON CONFLICT (user_id, plan_id) DO UPDATE SET
        is_active = EXCLUDED.is_active,
        expires_at = EXCLUDED.expires_at,
        updated_at = timezone('utc'::text, now());

    -- Atomic Audit Log Insertion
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
        'user.entitlement_change',
        'user',
        p_target::text,
        'success',
        p_reason,
        p_request_id,
        jsonb_build_object(
            'plan_id', p_plan_id,
            'is_active', p_is_active,
            'expires_at', p_expires_at,
            'source', 'admin_override'
        )
    ) RETURNING id INTO v_audit_id;

    RETURN jsonb_build_object(
        'success', true,
        'user_id', p_target,
        'plan_id', p_plan_id,
        'is_active', p_is_active,
        'expires_at', p_expires_at,
        'audit_id', v_audit_id
    );
END;
$$;

-- Restrict RPC execution permissions to service_role only
REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.admin_set_user_entitlement(UUID, UUID, TEXT, BOOLEAN, TIMESTAMPTZ, TEXT, TEXT) FROM PUBLIC, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_entitlement(UUID, UUID, TEXT, BOOLEAN, TIMESTAMPTZ, TEXT, TEXT) TO service_role;

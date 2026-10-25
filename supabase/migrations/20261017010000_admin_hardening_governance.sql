-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE: ADMIN HARDENING, GOVERNANCE & APPROVALS
-- Version: 20261017010000
-- Description: Additive Migration:
--              1. Concurrency-Safe admin_set_user_role RPC (Replaces invalid COUNT(*) FOR UPDATE with advisory lock)
--              2. Dual-Control Approval Requests Ledger (public.admin_approval_requests)
--              3. Security & Operational Incident Tracking (public.admin_incidents)
--              4. Challenge Release Governance & Rollback History (public.challenge_releases)
--              5. Granular Admin Operator Capabilities Model (public.admin_operator_capabilities)
--              6. Row Level Security (RLS) & Least-Privilege Grants
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Concurrency-Safe Role Mutation RPC
-- Resolves invalid PostgreSQL aggregate locking: replaces COUNT(*) FOR UPDATE
-- with transaction-scoped serialization advisory lock + row-level locking.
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
    -- 1. Acquire transaction-scoped exclusive advisory lock for admin role governance
    -- Guarantees serialization across concurrent admin promotion/demotion operations.
    PERFORM pg_advisory_xact_lock(hashtext('admin_role_governance_lock'));

    -- 2. Validation: Allowed role values
    IF p_new_role NOT IN ('user', 'specialist', 'moderator', 'admin') THEN
        RAISE EXCEPTION 'INVALID_ROLE: Role must be user, specialist, moderator, or admin';
    END IF;

    -- 3. Invariant: Self-change forbidden
    IF p_actor = p_target THEN
        RAISE EXCEPTION 'SELF_MODIFICATION_FORBIDDEN: Administrators cannot alter their own administrative role';
    END IF;

    -- 4. Authoritative Actor Verification: Actor must be an active administrator
    IF NOT EXISTS (
        SELECT 1 FROM public.user_roles 
        WHERE user_id = p_actor AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'ACTOR_NOT_ADMIN: The actor performing this role change is not an active administrator';
    END IF;

    -- 5. Fetch existing target role
    SELECT role INTO v_old_role 
    FROM public.user_roles 
    WHERE user_id = p_target;

    IF v_old_role IS NULL THEN
        RAISE EXCEPTION 'USER_NOT_FOUND: Target user does not possess a role record';
    END IF;

    -- 6. Invariant: Promotion to admin requires enrolled and verified TOTP MFA factor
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

    -- 7. Invariant: Last-admin demotion prevention (concurrency-safe via advisory lock & row lock)
    IF v_old_role = 'admin' AND p_new_role <> 'admin' THEN
        -- Lock all current admin rows for update
        PERFORM 1 FROM public.user_roles WHERE role = 'admin' FOR UPDATE;

        -- Count administrators without invalid aggregate FOR UPDATE
        SELECT COUNT(*) INTO v_admin_count
        FROM public.user_roles
        WHERE role = 'admin';

        IF v_admin_count <= 1 THEN
            RAISE EXCEPTION 'LAST_ADMIN_PROTECTION: Cannot demote the last remaining administrator in the system';
        END IF;
    END IF;

    -- 8. Execute role update
    UPDATE public.user_roles
    SET role = p_new_role, updated_at = timezone('utc'::text, now())
    WHERE user_id = p_target;

    -- Also mirror role in public.profiles for backward compatibility
    UPDATE public.profiles
    SET role = p_new_role, updated_at = timezone('utc'::text, now())
    WHERE id = p_target;

    -- 9. Atomic Audit Log Insertion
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

-- Restrict RPC execution to service_role only
REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- 2. Dual-Control Approval Requests Ledger (public.admin_approval_requests)
-- Enforces two-person rule for high-risk mutations (promotions, manual grants, refunds)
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
    payload_hash TEXT NOT NULL, -- SHA-256 hash of proposed payload for tamper detection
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
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'admin_approval_requests' AND policyname = 'Authenticated operators can view approval requests') THEN
        CREATE POLICY "Authenticated operators can view approval requests"
            ON public.admin_approval_requests FOR SELECT
            TO authenticated
            USING (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. Operational & Security Incidents Tracker (public.admin_incidents)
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
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'admin_incidents' AND policyname = 'Authenticated operators can view incidents') THEN
        CREATE POLICY "Authenticated operators can view incidents"
            ON public.admin_incidents FOR SELECT
            TO authenticated
            USING (true);
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Challenge Release Governance & Rollback History (public.challenge_releases)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.challenge_releases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challenge_id TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    content_hash TEXT NOT NULL, -- SHA-256 of manifest + assets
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
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'challenge_releases' AND policyname = 'Public can view active releases') THEN
        CREATE POLICY "Public can view active releases"
            ON public.challenge_releases FOR SELECT
            TO authenticated, anon
            USING (status = 'active');
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 5. Granular Admin Operator Capabilities Model (public.admin_operator_capabilities)
-- Decouples admin console capabilities from application user roles.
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
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'admin_operator_capabilities' AND policyname = 'Operators can view own capabilities') THEN
        CREATE POLICY "Operators can view own capabilities"
            ON public.admin_operator_capabilities FOR SELECT
            TO authenticated
            USING (auth.uid() = user_id);
    END IF;
END $$;

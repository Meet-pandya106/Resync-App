-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE: ADMIN PANEL HARDENING & AUDIT INTEGRITY FIXES
-- Version: 20261016010000
-- Description: Additive Migration:
--              1. Statement-level BEFORE TRUNCATE anti-tamper trigger on admin_audit_events
--              2. Explicit REVOKE of UPDATE, DELETE, TRUNCATE on admin_audit_events
--              3. Role RPC target TOTP MFA verification enforcement
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Anti-Tamper: Statement-Level BEFORE TRUNCATE Trigger
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_admin_audit_truncate()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'TRUNCATE_FORBIDDEN: Table public.admin_audit_events is strictly append-only and cannot be truncated';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_admin_audit_truncate ON public.admin_audit_events;
CREATE TRIGGER trg_prevent_admin_audit_truncate
    BEFORE TRUNCATE ON public.admin_audit_events
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_admin_audit_truncate();

-- ------------------------------------------------------------------------------
-- 2. Explicit Permission Hardening on admin_audit_events
-- ------------------------------------------------------------------------------
REVOKE ALL ON public.admin_audit_events FROM PUBLIC, anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.admin_audit_events FROM service_role;
GRANT INSERT, SELECT ON public.admin_audit_events TO service_role;

-- ------------------------------------------------------------------------------
-- 3. Atomic Role Mutation RPC Update: Target TOTP MFA Factor Requirement (F-08)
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

    -- Invariant: Promotion to admin requires enrolled and verified TOTP MFA factor (F-08)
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

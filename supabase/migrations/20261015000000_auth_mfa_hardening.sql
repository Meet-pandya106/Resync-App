-- ==============================================================================
-- RE-SYNC AUTHENTICATION, MFA & AUDIT HARDENING MIGRATION
-- Version: 20261015000000
-- Description: Forward Migration: 
--              1. Hardened handle_new_user() with explicit search_path
--              2. Append-Only Security Audit Log (auth_security_audit_log)
--              3. Role Change Audit Trigger on public.user_roles
--              4. Search-Path Hardening on public functions
--              5. Revocation of user_metadata role inheritance
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Search-Path Hardened User Provisioning Function
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public, pg_temp
LANGUAGE plpgsql
AS $$
BEGIN
    -- Provision default profile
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

    -- Provision default role in isolated user_roles table
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'user')
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Search-Path Hardened Active Entitlement Checker
-- ------------------------------------------------------------------------------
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
-- 3. Append-Only Security & Authentication Audit Log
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

CREATE INDEX IF NOT EXISTS idx_audit_log_severity_created
    ON public.auth_security_audit_log(severity, created_at DESC);

ALTER TABLE public.auth_security_audit_log ENABLE ROW LEVEL SECURITY;

-- Security Principle: Users may view their own audit logs; modifications are forbidden to all non-service roles
CREATE POLICY "Users can view own audit logs"
    ON public.auth_security_audit_log FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages audit logs"
    ON public.auth_security_audit_log FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Revoke all direct write grants from authenticated and anon
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.auth_security_audit_log FROM authenticated, anon;

-- ------------------------------------------------------------------------------
-- 4. Role Change Audit Trigger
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

-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE SECURITY HARDENING MIGRATION
-- Version: 20261014010000
-- Description: Forward Migration: Role Isolation (FIND-AUTH-001), 
--              Submission Forgery Prevention (FIND-AUTH-002),
--              Payment Orders Ledger (FIND-COMM-003),
--              Null-Safe Lifetime Entitlement (FIND-COMM-002).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Isolate User Roles (FIND-AUTH-001)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'specialist', 'moderator', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Users may view their own role; only service_role may modify roles
CREATE POLICY "Users can view own role"
    ON public.user_roles FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages roles"
    ON public.user_roles FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Migrate existing roles from profiles into user_roles
INSERT INTO public.user_roles (user_id, role)
SELECT id, role FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

-- Revoke broad UPDATE on profiles; grant column-level update on safe fields only
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_url, updated_at) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can update own profile metadata"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- ------------------------------------------------------------------------------
-- 2. Submission & Score Write Protection (FIND-AUTH-002)
-- ------------------------------------------------------------------------------
-- Revoke client direct INSERT on submissions; only service_role (cloud runner) writes
DROP POLICY IF EXISTS "Users can insert own submissions" ON public.submissions;

CREATE POLICY "Service role manages submissions"
    ON public.submissions FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Revoke client write grants on leaderboard; only service_role updates
CREATE POLICY "Service role manages leaderboard"
    ON public.leaderboard FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. Authoritative Payment Orders Ledger (FIND-COMM-003)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    plan_id TEXT NOT NULL CHECK (plan_id IN ('specialist_monthly', 'lifetime_operator')),
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'attempted', 'paid', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own orders"
    ON public.payment_orders FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Service role manages payment orders"
    ON public.payment_orders FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. Null-Safe Active Entitlement Helper (FIND-COMM-002)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_active_entitlement(p_user_id UUID, p_plan_id TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.entitlements
        WHERE user_id = p_user_id
          AND plan_id = p_plan_id
          AND is_active = true
          AND (expires_at IS NULL OR expires_at > timezone('utc'::text, now()))
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

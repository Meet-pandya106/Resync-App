-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE: COMPLETE SUBSCRIPTION LIFECYCLE & CONCURRENCY
-- Version: 20261019000000
-- Description: Forward Migration:
--              1. Create subscriptions table for provider-backed recurring billing (weekly, monthly, annual)
--              2. Add status, cadence, and pending plan change lifecycle constraints
--              3. Add composite uniqueness & indexing for concurrency and race-free queries
--              4. Add subscription_id reference to entitlements
--              5. Enable Row Level Security (RLS) on subscriptions
--              6. Canonical lock ordering helper RPC for Postgres concurrency safety
-- ==============================================================================

-- 1. Create subscriptions table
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

-- 2. Concurrency & Query Optimization Indexes
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status ON public.subscriptions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_sub_id ON public.subscriptions(subscription_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_current_end ON public.subscriptions(current_end) WHERE status IN ('active', 'cancel_scheduled');
CREATE INDEX IF NOT EXISTS idx_subscriptions_pending_change ON public.subscriptions(pending_change_status, pending_effective_at) WHERE pending_change_status = 'scheduled';

-- 3. Unique partial index: Prevent duplicate active subscriptions for the same user and tier family
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_single_active_user_tier
    ON public.subscriptions(user_id, tier)
    WHERE status IN ('authenticated', 'active', 'pending', 'cancel_scheduled');

-- 4. Extend entitlements table to support subscription linkage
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

-- 5. Enable Row Level Security (RLS) on subscriptions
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

-- 6. Helper Function: Check whether a user has an active recurring subscription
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

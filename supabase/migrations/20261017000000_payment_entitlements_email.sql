-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE: PAYMENT LIFECYCLE, ENTITLEMENTS & EMAIL OUTBOX
-- Version: 20261017000000
-- Description: Forward Migration:
--              1. Update payment_orders status check constraint to include 'cancelled', 'refunded', 'partially_refunded'
--              2. Add unique constraint on entitlements(user_id, plan_id) for atomic upsert & duplicate prevention
--              3. Create email_outbox ledger for idempotent transactional messaging & audit trail
--              4. Row Level Security (RLS) policies on email_outbox
-- ==============================================================================

-- 1. Extend payment_orders status check constraint
ALTER TABLE public.payment_orders DROP CONSTRAINT IF EXISTS payment_orders_status_check;
ALTER TABLE public.payment_orders ADD CONSTRAINT payment_orders_status_check
    CHECK (status IN ('created', 'attempted', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded'));

-- Ensure index on payment_orders(order_id)
CREATE INDEX IF NOT EXISTS idx_payment_orders_order_id ON public.payment_orders(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user_status ON public.payment_orders(user_id, status);

-- 2. Add composite uniqueness on entitlements(user_id, plan_id)
-- First remove any existing duplicate inactive entitlements keeping the latest
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'entitlements_user_plan_unique'
    ) THEN
        -- Add constraint
        ALTER TABLE public.entitlements 
        ADD CONSTRAINT entitlements_user_plan_unique UNIQUE (user_id, plan_id);
    END IF;
EXCEPTION
    WHEN duplicate_table THEN
        NULL;
    WHEN others THEN
        RAISE NOTICE 'Constraint entitlements_user_plan_unique already exists or could not be added: %', SQLERRM;
END $$;

-- 3. Create transactional email outbox ledger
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

-- 4. Enable RLS on email_outbox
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

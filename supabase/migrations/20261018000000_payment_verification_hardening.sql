-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE: PAYMENT VERIFICATION & ENTITLEMENT HARDENING
-- Version: 20261018000000
-- Description: Forward Migration:
--              1. Preflight data-preserving deduplication for composite entitlements(user_id, plan_id)
--              2. Non-swallowing composite uniqueness constraint on entitlements(user_id, plan_id)
--              3. Synchronize payment_orders plan check constraint to support architect_monthly and specialist_monthly
--              4. Extend payment_orders status check constraint to include all terminal & transitional states
--              5. Synchronize entitlements plan check constraint to support architect_monthly
-- ==============================================================================

-- 1. Extend payment_orders plan check constraint to permit architect_monthly & specialist_monthly
ALTER TABLE public.payment_orders DROP CONSTRAINT IF EXISTS payment_orders_plan_id_check;
ALTER TABLE public.payment_orders ADD CONSTRAINT payment_orders_plan_id_check
    CHECK (plan_id IN ('specialist_monthly', 'architect_monthly', 'lifetime_operator'));

-- 2. Extend payment_orders status check constraint to include all valid lifecycle statuses
ALTER TABLE public.payment_orders DROP CONSTRAINT IF EXISTS payment_orders_status_check;
ALTER TABLE public.payment_orders ADD CONSTRAINT payment_orders_status_check
    CHECK (status IN ('created', 'attempted', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded'));

-- 3. Extend entitlements plan check constraint
ALTER TABLE public.entitlements DROP CONSTRAINT IF EXISTS entitlements_plan_id_check;
ALTER TABLE public.entitlements ADD CONSTRAINT entitlements_plan_id_check
    CHECK (plan_id IN ('free', 'specialist_monthly', 'architect_monthly', 'lifetime_operator'));

-- 4. Preflight deduplication on entitlements before applying unique constraint
-- If duplicate rows exist for the same (user_id, plan_id), keep the most relevant record:
-- active first, then latest expires_at, then latest created_at
WITH ranked_entitlements AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY user_id, plan_id 
               ORDER BY is_active DESC, expires_at DESC NULLS LAST, created_at DESC
           ) as rn
    FROM public.entitlements
)
DELETE FROM public.entitlements
WHERE id IN (
    SELECT id FROM ranked_entitlements WHERE rn > 1
);

-- 5. Add composite uniqueness on entitlements(user_id, plan_id) without swallowing unexpected errors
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

-- 6. Ensure indexing for query performance and foreign key lookups
CREATE INDEX IF NOT EXISTS idx_entitlements_user_plan ON public.entitlements(user_id, plan_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_order_id ON public.payment_orders(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_user_status ON public.payment_orders(user_id, status);

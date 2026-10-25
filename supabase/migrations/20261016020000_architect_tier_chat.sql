-- ==============================================================================
-- RE-SYNC PRODUCTION DATABASE: ARCHITECT TIER & CHATBOT INFRASTRUCTURE
-- Version: 20261016020000
-- Description: Forward Migration:
--              1. Support 'architect_monthly' tier in entitlements and payment_orders
--              2. Update admin_set_user_entitlement to support architect plan
--              3. Optional architect chat logging and telemetry support
-- ==============================================================================

-- 1. Extend entitlements check constraint to permit architect_monthly
ALTER TABLE public.entitlements DROP CONSTRAINT IF EXISTS entitlements_plan_id_check;
ALTER TABLE public.entitlements ADD CONSTRAINT entitlements_plan_id_check
    CHECK (plan_id IN ('free', 'specialist_monthly', 'architect_monthly', 'lifetime_operator', 'premium_lifetime'));

-- 2. Extend payment_orders check constraint to permit architect_monthly
ALTER TABLE public.payment_orders DROP CONSTRAINT IF EXISTS payment_orders_plan_id_check;
ALTER TABLE public.payment_orders ADD CONSTRAINT payment_orders_plan_id_check
    CHECK (plan_id IN ('specialist_monthly', 'architect_monthly', 'lifetime_operator', 'premium_lifetime'));

-- 3. Update admin_set_user_entitlement to accept architect_monthly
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
    IF p_plan_id NOT IN ('specialist_monthly', 'architect_monthly', 'lifetime_operator', 'premium_lifetime') THEN
        RAISE EXCEPTION 'INVALID_PLAN: Plan must be specialist_monthly, architect_monthly, or lifetime_operator';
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

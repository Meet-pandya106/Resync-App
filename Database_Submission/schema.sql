


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."admin_set_user_entitlement"("p_actor" "uuid", "p_target" "uuid", "p_plan_id" "text", "p_duration_days" integer, "p_reason" "text", "p_request_id" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    v_old_plan TEXT;
    v_new_expires TIMESTAMPTZ;
    v_audit_id UUID;
BEGIN
    IF p_plan_id NOT IN ('free', 'specialist_monthly', 'premium_lifetime') THEN
        RAISE EXCEPTION 'INVALID_PLAN: Plan must be free, specialist_monthly, or premium_lifetime';
    END IF;

    SELECT plan_id INTO v_old_plan 
    FROM public.entitlements 
    WHERE user_id = p_target AND is_active = true 
    ORDER BY expires_at DESC LIMIT 1;

    v_new_expires := CASE 
        WHEN p_plan_id = 'free' THEN timezone('utc'::text, now())
        WHEN p_plan_id = 'premium_lifetime' THEN timezone('utc'::text, now() + interval '100 years')
        ELSE timezone('utc'::text, now() + (p_duration_days || ' days')::interval)
    END;

    INSERT INTO public.entitlements (
        user_id, plan_id, verified_at, expires_at, is_active, updated_at
    ) VALUES (
        p_target, p_plan_id, timezone('utc'::text, now()), v_new_expires, (p_plan_id <> 'free'), timezone('utc'::text, now())
    ) ON CONFLICT (user_id) DO UPDATE SET
        plan_id = EXCLUDED.plan_id,
        expires_at = EXCLUDED.expires_at,
        is_active = EXCLUDED.is_active,
        updated_at = EXCLUDED.updated_at;

    INSERT INTO public.admin_audit_events (
        actor_id, actor_role, action, target_type, target_id, outcome, reason, request_id, metadata
    ) VALUES (
        p_actor, 'admin', 'user.entitlement_change', 'user', p_target::text, 'success', p_reason, p_request_id,
        jsonb_build_object('oldPlan', COALESCE(v_old_plan, 'free'), 'newPlan', p_plan_id, 'expiresAt', v_new_expires)
    ) RETURNING id INTO v_audit_id;

    RETURN jsonb_build_object(
        'success', true,
        'targetUserId', p_target,
        'oldPlan', COALESCE(v_old_plan, 'free'),
        'newPlan', p_plan_id,
        'expiresAt', v_new_expires,
        'auditEventId', v_audit_id
    );
END;
$$;


ALTER FUNCTION "public"."admin_set_user_entitlement"("p_actor" "uuid", "p_target" "uuid", "p_plan_id" "text", "p_duration_days" integer, "p_reason" "text", "p_request_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_user_role"("p_actor" "uuid", "p_target" "uuid", "p_new_role" "text", "p_reason" "text", "p_request_id" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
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


ALTER FUNCTION "public"."admin_set_user_role"("p_actor" "uuid", "p_target" "uuid", "p_new_role" "text", "p_reason" "text", "p_request_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."audit_user_role_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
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


ALTER FUNCTION "public"."audit_user_role_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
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


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_active_entitlement"("p_user_id" "uuid", "p_plan_id" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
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


ALTER FUNCTION "public"."has_active_entitlement"("p_user_id" "uuid", "p_plan_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_active_subscription"("p_user_id" "uuid", "p_tier" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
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


ALTER FUNCTION "public"."has_active_subscription"("p_user_id" "uuid", "p_tier" "text") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."admin_approval_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "action_type" "text" NOT NULL,
    "target_type" "text" NOT NULL,
    "target_id" "text" NOT NULL,
    "proposed_payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "payload_hash" "text" NOT NULL,
    "reason" "text" NOT NULL,
    "requester_id" "uuid",
    "approver_id" "uuid",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "decision_reason" "text",
    "expires_at" timestamp with time zone DEFAULT ("timezone"('utc'::"text", "now"()) + '24:00:00'::interval) NOT NULL,
    "decided_at" timestamp with time zone,
    "executed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "admin_approval_requests_action_type_check" CHECK (("action_type" = ANY (ARRAY['role_promotion'::"text", 'manual_entitlement'::"text", 'pricing_change'::"text", 'refund_issuance'::"text", 'bulk_suspension'::"text", 'challenge_release'::"text", 'policy_override'::"text"]))),
    CONSTRAINT "admin_approval_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text", 'expired'::"text", 'executed'::"text", 'failed'::"text"]))),
    CONSTRAINT "chk_different_actors" CHECK ((("approver_id" IS NULL) OR ("approver_id" <> "requester_id")))
);


ALTER TABLE "public"."admin_approval_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."admin_audit_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "occurred_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "actor_id" "uuid",
    "actor_role" "text",
    "action" "text" NOT NULL,
    "target_type" "text",
    "target_id" "text",
    "outcome" "text" NOT NULL,
    "reason" "text",
    "request_id" "text",
    "ip_trunc" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "admin_audit_events_outcome_check" CHECK (("outcome" = ANY (ARRAY['success'::"text", 'denied'::"text", 'failure'::"text"]))),
    CONSTRAINT "chk_admin_audit_metadata_size" CHECK (("pg_column_size"("metadata") < 4096))
);


ALTER TABLE "public"."admin_audit_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."admin_incidents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "severity" "text" NOT NULL,
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "affected_subsystem" "text" NOT NULL,
    "assigned_to" "uuid",
    "created_by" "uuid",
    "related_event_ids" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "resolution_notes" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "resolved_at" timestamp with time zone,
    CONSTRAINT "admin_incidents_severity_check" CHECK (("severity" = ANY (ARRAY['P0_CRITICAL'::"text", 'P1_HIGH'::"text", 'P2_MEDIUM'::"text", 'P3_LOW'::"text"]))),
    CONSTRAINT "admin_incidents_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'acknowledged'::"text", 'investigating'::"text", 'mitigated'::"text", 'resolved'::"text", 'closed'::"text"])))
);


ALTER TABLE "public"."admin_incidents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."admin_operator_capabilities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "operator_role" "text" DEFAULT 'admin'::"text" NOT NULL,
    "capabilities" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "granted_by" "uuid",
    "granted_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "admin_operator_capabilities_operator_role_check" CHECK (("operator_role" = ANY (ARRAY['super_admin'::"text", 'security_admin'::"text", 'billing_operator'::"text", 'support_operator'::"text", 'content_operator'::"text", 'release_manager'::"text", 'auditor'::"text", 'admin'::"text"])))
);


ALTER TABLE "public"."admin_operator_capabilities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."auth_security_audit_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "event_type" "text" NOT NULL,
    "severity" "text" DEFAULT 'info'::"text" NOT NULL,
    "details" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "ip_address" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "auth_security_audit_log_event_type_check" CHECK (("event_type" = ANY (ARRAY['user_registered'::"text", 'login_password'::"text", 'login_oauth'::"text", 'login_mfa_challenge'::"text", 'mfa_factor_enrolled'::"text", 'mfa_factor_verified'::"text", 'mfa_factor_unenrolled'::"text", 'password_reset_requested'::"text", 'password_reset_completed'::"text", 'role_elevated'::"text", 'role_demoted'::"text", 'unauthorized_admin_attempt'::"text", 'session_revoked'::"text"]))),
    CONSTRAINT "auth_security_audit_log_severity_check" CHECK (("severity" = ANY (ARRAY['info'::"text", 'warning'::"text", 'critical'::"text"])))
);


ALTER TABLE "public"."auth_security_audit_log" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."challenge_drafts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "challenge_id" "text" NOT NULL,
    "revision" integer DEFAULT 1 NOT NULL,
    "fields" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "challenge_drafts_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'validated'::"text", 'archived'::"text"]))),
    CONSTRAINT "chk_challenge_draft_fields_size" CHECK (("pg_column_size"("fields") < 65536))
);


ALTER TABLE "public"."challenge_drafts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."challenge_releases" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "challenge_id" "text" NOT NULL,
    "version" integer DEFAULT 1 NOT NULL,
    "content_hash" "text" NOT NULL,
    "manifest" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "released_by" "uuid",
    "approved_by" "uuid",
    "approval_request_id" "uuid",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "rollback_reason" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "challenge_releases_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'superseded'::"text", 'rolled_back'::"text"])))
);


ALTER TABLE "public"."challenge_releases" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_outbox" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "idempotency_key" "text" NOT NULL,
    "user_id" "uuid",
    "order_id" "text",
    "email_type" "text" NOT NULL,
    "recipient_email" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'queued'::"text" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_attempt_at" timestamp with time zone,
    "sent_at" timestamp with time zone,
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "email_outbox_email_type_check" CHECK (("email_type" = ANY (ARRAY['purchase_receipt'::"text", 'payment_failed'::"text", 'plan_activated'::"text", 'security_alert'::"text"]))),
    CONSTRAINT "email_outbox_status_check" CHECK (("status" = ANY (ARRAY['queued'::"text", 'sending'::"text", 'sent'::"text", 'failed'::"text", 'permanent_failure'::"text"])))
);


ALTER TABLE "public"."email_outbox" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."entitlements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "plan_id" "text" NOT NULL,
    "razorpay_order_id" "text" NOT NULL,
    "razorpay_payment_id" "text" NOT NULL,
    "verified_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "subscription_id" "text",
    CONSTRAINT "entitlements_plan_id_check" CHECK (("plan_id" = ANY (ARRAY['free'::"text", 'specialist_monthly'::"text", 'architect_monthly'::"text", 'lifetime_operator'::"text", 'premium_lifetime'::"text"])))
);


ALTER TABLE "public"."entitlements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."leaderboard" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "score" integer DEFAULT 0 NOT NULL,
    "nodes_completed" integer DEFAULT 0 NOT NULL,
    "avg_security_rating" integer DEFAULT 100 NOT NULL,
    "last_sync_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."leaderboard" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payment_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "payload" "jsonb" NOT NULL,
    "processed" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);


ALTER TABLE "public"."payment_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payment_orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "plan_id" "text" NOT NULL,
    "amount" integer NOT NULL,
    "currency" "text" DEFAULT 'INR'::"text" NOT NULL,
    "status" "text" DEFAULT 'created'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "payment_orders_plan_id_check" CHECK (("plan_id" = ANY (ARRAY['specialist_monthly'::"text", 'architect_monthly'::"text", 'lifetime_operator'::"text", 'premium_lifetime'::"text"]))),
    CONSTRAINT "payment_orders_status_check" CHECK (("status" = ANY (ARRAY['created'::"text", 'attempted'::"text", 'paid'::"text", 'failed'::"text", 'cancelled'::"text", 'refunded'::"text", 'partially_refunded'::"text"])))
);


ALTER TABLE "public"."payment_orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'user'::"text" NOT NULL,
    "clearance_tier" "text" DEFAULT 'OPERATOR'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "username" "text",
    "display_name" "text",
    "avatar_url" "text",
    "clearance_level" "text",
    "email" "text",
    CONSTRAINT "profiles_clearance_tier_check" CHECK (("clearance_tier" = ANY (ARRAY['OPERATOR'::"text", 'SPECIALIST'::"text"]))),
    CONSTRAINT "profiles_role_check" CHECK (("role" = ANY (ARRAY['user'::"text", 'admin'::"text"])))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "scenario_id" "text" NOT NULL,
    "node_id" "text" NOT NULL,
    "language" "text" NOT NULL,
    "code" "text" NOT NULL,
    "status" "text" NOT NULL,
    "exploit_rate" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "challenge_id" "text",
    CONSTRAINT "submissions_exploit_rate_check" CHECK ((("exploit_rate" >= 0) AND ("exploit_rate" <= 100))),
    CONSTRAINT "submissions_status_check" CHECK (("status" = ANY (ARRAY['SYNCED'::"text", 'FAILED'::"text", 'UNSYNC'::"text"])))
);


ALTER TABLE "public"."submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "subscription_id" "text" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "plan_id" "text" NOT NULL,
    "tier" "text" NOT NULL,
    "cadence" "text" NOT NULL,
    "provider_plan_id" "text" NOT NULL,
    "status" "text" NOT NULL,
    "provider_status" "text" NOT NULL,
    "amount" integer NOT NULL,
    "currency" "text" DEFAULT 'INR'::"text" NOT NULL,
    "current_start" timestamp with time zone,
    "current_end" timestamp with time zone,
    "charge_at" timestamp with time zone,
    "cancel_at_cycle_end" boolean DEFAULT false NOT NULL,
    "cancelled_at" timestamp with time zone,
    "pending_plan_id" "text",
    "pending_cadence" "text",
    "pending_effective_at" timestamp with time zone,
    "pending_change_status" "text" DEFAULT 'none'::"text" NOT NULL,
    "version" integer DEFAULT 1 NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    CONSTRAINT "chk_period_validity" CHECK ((("current_start" IS NULL) OR ("current_end" IS NULL) OR ("current_start" <= "current_end"))),
    CONSTRAINT "subscriptions_amount_check" CHECK (("amount" >= 0)),
    CONSTRAINT "subscriptions_cadence_check" CHECK (("cadence" = ANY (ARRAY['weekly'::"text", 'monthly'::"text", 'annual'::"text"]))),
    CONSTRAINT "subscriptions_pending_cadence_check" CHECK ((("pending_cadence" IS NULL) OR ("pending_cadence" = ANY (ARRAY['weekly'::"text", 'monthly'::"text", 'annual'::"text"])))),
    CONSTRAINT "subscriptions_pending_change_status_check" CHECK (("pending_change_status" = ANY (ARRAY['none'::"text", 'scheduled'::"text", 'in_progress'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "subscriptions_status_check" CHECK (("status" = ANY (ARRAY['created'::"text", 'authenticated'::"text", 'active'::"text", 'pending'::"text", 'halted'::"text", 'cancel_scheduled'::"text", 'cancelled'::"text", 'completed'::"text", 'expired'::"text"]))),
    CONSTRAINT "subscriptions_tier_check" CHECK (("tier" = ANY (ARRAY['SPECIALIST'::"text", 'ARCHITECT'::"text", 'PREMIUM'::"text"])))
);


ALTER TABLE "public"."subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_roles" (
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'user'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "clearance_tier" "text" DEFAULT 'FREE'::"text",
    CONSTRAINT "user_roles_role_check" CHECK (("role" = ANY (ARRAY['user'::"text", 'specialist'::"text", 'moderator'::"text", 'admin'::"text"])))
);


ALTER TABLE "public"."user_roles" OWNER TO "postgres";


ALTER TABLE ONLY "public"."admin_approval_requests"
    ADD CONSTRAINT "admin_approval_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."admin_audit_events"
    ADD CONSTRAINT "admin_audit_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."admin_incidents"
    ADD CONSTRAINT "admin_incidents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."admin_operator_capabilities"
    ADD CONSTRAINT "admin_operator_capabilities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."auth_security_audit_log"
    ADD CONSTRAINT "auth_security_audit_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."challenge_drafts"
    ADD CONSTRAINT "challenge_drafts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."challenge_releases"
    ADD CONSTRAINT "challenge_releases_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_outbox"
    ADD CONSTRAINT "email_outbox_idempotency_key_key" UNIQUE ("idempotency_key");



ALTER TABLE ONLY "public"."email_outbox"
    ADD CONSTRAINT "email_outbox_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."entitlements"
    ADD CONSTRAINT "entitlements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."entitlements"
    ADD CONSTRAINT "entitlements_razorpay_order_id_key" UNIQUE ("razorpay_order_id");



ALTER TABLE ONLY "public"."entitlements"
    ADD CONSTRAINT "entitlements_razorpay_payment_id_key" UNIQUE ("razorpay_payment_id");



ALTER TABLE ONLY "public"."entitlements"
    ADD CONSTRAINT "entitlements_user_plan_unique" UNIQUE ("user_id", "plan_id");



ALTER TABLE ONLY "public"."leaderboard"
    ADD CONSTRAINT "leaderboard_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."leaderboard"
    ADD CONSTRAINT "leaderboard_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."payment_events"
    ADD CONSTRAINT "payment_events_event_id_key" UNIQUE ("event_id");



ALTER TABLE ONLY "public"."payment_events"
    ADD CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_orders"
    ADD CONSTRAINT "payment_orders_order_id_key" UNIQUE ("order_id");



ALTER TABLE ONLY "public"."payment_orders"
    ADD CONSTRAINT "payment_orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."submissions"
    ADD CONSTRAINT "submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_subscription_id_key" UNIQUE ("subscription_id");



ALTER TABLE ONLY "public"."challenge_drafts"
    ADD CONSTRAINT "uq_challenge_draft_revision" UNIQUE ("challenge_id", "revision");



ALTER TABLE ONLY "public"."challenge_releases"
    ADD CONSTRAINT "uq_challenge_version" UNIQUE ("challenge_id", "version");



ALTER TABLE ONLY "public"."admin_operator_capabilities"
    ADD CONSTRAINT "uq_operator_capability" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id");



CREATE INDEX "entitlements_active_idx" ON "public"."entitlements" USING "btree" ("user_id", "is_active");



CREATE INDEX "entitlements_user_id_idx" ON "public"."entitlements" USING "btree" ("user_id");



CREATE INDEX "idx_admin_audit_action_occurred" ON "public"."admin_audit_events" USING "btree" ("action", "occurred_at" DESC);



CREATE INDEX "idx_admin_audit_actor_occurred" ON "public"."admin_audit_events" USING "btree" ("actor_id", "occurred_at" DESC);



CREATE INDEX "idx_admin_audit_occurred" ON "public"."admin_audit_events" USING "btree" ("occurred_at" DESC);



CREATE INDEX "idx_admin_audit_target" ON "public"."admin_audit_events" USING "btree" ("target_type", "target_id");



CREATE INDEX "idx_admin_incidents_created" ON "public"."admin_incidents" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_admin_incidents_status_sev" ON "public"."admin_incidents" USING "btree" ("status", "severity");



CREATE INDEX "idx_approval_requests_action" ON "public"."admin_approval_requests" USING "btree" ("action_type", "target_id");



CREATE INDEX "idx_approval_requests_requester" ON "public"."admin_approval_requests" USING "btree" ("requester_id");



CREATE INDEX "idx_approval_requests_status" ON "public"."admin_approval_requests" USING "btree" ("status", "created_at" DESC);



CREATE INDEX "idx_audit_log_user_event" ON "public"."auth_security_audit_log" USING "btree" ("user_id", "event_type", "created_at" DESC);



CREATE INDEX "idx_challenge_releases_id_ver" ON "public"."challenge_releases" USING "btree" ("challenge_id", "version" DESC);



CREATE INDEX "idx_email_outbox_order" ON "public"."email_outbox" USING "btree" ("order_id");



CREATE INDEX "idx_email_outbox_status" ON "public"."email_outbox" USING "btree" ("status");



CREATE INDEX "idx_email_outbox_user" ON "public"."email_outbox" USING "btree" ("user_id");



CREATE INDEX "idx_entitlements_subscription_id" ON "public"."entitlements" USING "btree" ("subscription_id");



CREATE INDEX "idx_entitlements_user_active" ON "public"."entitlements" USING "btree" ("user_id", "is_active", "expires_at");



CREATE INDEX "idx_leaderboard_score" ON "public"."leaderboard" USING "btree" ("score" DESC, "nodes_completed" DESC);



CREATE INDEX "idx_operator_capabilities_role" ON "public"."admin_operator_capabilities" USING "btree" ("operator_role");



CREATE INDEX "idx_payment_orders_order_id" ON "public"."payment_orders" USING "btree" ("order_id");



CREATE INDEX "idx_payment_orders_user_status" ON "public"."payment_orders" USING "btree" ("user_id", "status");



CREATE INDEX "idx_submissions_user_scenario" ON "public"."submissions" USING "btree" ("user_id", "scenario_id", "node_id");



CREATE INDEX "idx_subscriptions_current_end" ON "public"."subscriptions" USING "btree" ("current_end") WHERE ("status" = ANY (ARRAY['active'::"text", 'cancel_scheduled'::"text"]));



CREATE INDEX "idx_subscriptions_pending_change" ON "public"."subscriptions" USING "btree" ("pending_change_status", "pending_effective_at") WHERE ("pending_change_status" = 'scheduled'::"text");



CREATE UNIQUE INDEX "idx_subscriptions_single_active_user_tier" ON "public"."subscriptions" USING "btree" ("user_id", "tier") WHERE ("status" = ANY (ARRAY['authenticated'::"text", 'active'::"text", 'pending'::"text", 'cancel_scheduled'::"text"]));



CREATE INDEX "idx_subscriptions_sub_id" ON "public"."subscriptions" USING "btree" ("subscription_id");



CREATE INDEX "idx_subscriptions_user_status" ON "public"."subscriptions" USING "btree" ("user_id", "status");



CREATE OR REPLACE TRIGGER "trg_audit_user_role_change" AFTER UPDATE ON "public"."user_roles" FOR EACH ROW EXECUTE FUNCTION "public"."audit_user_role_change"();



ALTER TABLE ONLY "public"."admin_approval_requests"
    ADD CONSTRAINT "admin_approval_requests_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."admin_approval_requests"
    ADD CONSTRAINT "admin_approval_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."admin_incidents"
    ADD CONSTRAINT "admin_incidents_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."admin_incidents"
    ADD CONSTRAINT "admin_incidents_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."admin_operator_capabilities"
    ADD CONSTRAINT "admin_operator_capabilities_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."admin_operator_capabilities"
    ADD CONSTRAINT "admin_operator_capabilities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."auth_security_audit_log"
    ADD CONSTRAINT "auth_security_audit_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."challenge_releases"
    ADD CONSTRAINT "challenge_releases_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "public"."admin_approval_requests"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."challenge_releases"
    ADD CONSTRAINT "challenge_releases_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."challenge_releases"
    ADD CONSTRAINT "challenge_releases_released_by_fkey" FOREIGN KEY ("released_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."email_outbox"
    ADD CONSTRAINT "email_outbox_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."entitlements"
    ADD CONSTRAINT "entitlements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."leaderboard"
    ADD CONSTRAINT "leaderboard_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."payment_orders"
    ADD CONSTRAINT "payment_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."submissions"
    ADD CONSTRAINT "submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Authenticated operators can view approval requests" ON "public"."admin_approval_requests" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Authenticated operators can view incidents" ON "public"."admin_incidents" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Leaderboard viewable by all authenticated users" ON "public"."leaderboard" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Operators can view own capabilities" ON "public"."admin_operator_capabilities" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Public can view active releases" ON "public"."challenge_releases" FOR SELECT TO "authenticated", "anon" USING (("status" = 'active'::"text"));



CREATE POLICY "Public profiles are viewable by authenticated users" ON "public"."profiles" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Service role full management on admin_approval_requests" ON "public"."admin_approval_requests" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full management on admin_incidents" ON "public"."admin_incidents" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full management on admin_operator_capabilities" ON "public"."admin_operator_capabilities" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full management on challenge_releases" ON "public"."challenge_releases" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full management on email_outbox" ON "public"."email_outbox" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full management on entitlements" ON "public"."entitlements" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full management on subscriptions" ON "public"."subscriptions" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages audit logs" ON "public"."auth_security_audit_log" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages leaderboard" ON "public"."leaderboard" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages payment orders" ON "public"."payment_orders" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages roles" ON "public"."user_roles" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages submissions" ON "public"."submissions" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role manages webhook events" ON "public"."payment_events" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Users can update own profile metadata" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "id")) WITH CHECK (("auth"."uid"() = "id"));



CREATE POLICY "Users can view own audit logs" ON "public"."auth_security_audit_log" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own email outbox records" ON "public"."email_outbox" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own entitlements" ON "public"."entitlements" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own orders" ON "public"."payment_orders" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own role" ON "public"."user_roles" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own submissions" ON "public"."submissions" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own subscriptions" ON "public"."subscriptions" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own entitlements" ON "public"."entitlements" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own profile" ON "public"."profiles" FOR SELECT USING (("auth"."uid"() = "id"));



ALTER TABLE "public"."admin_approval_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."admin_audit_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."admin_incidents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."admin_operator_capabilities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."auth_security_audit_log" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."challenge_drafts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."challenge_releases" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_outbox" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."entitlements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."leaderboard" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."payment_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."payment_orders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_roles" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































GRANT ALL ON FUNCTION "public"."admin_set_user_entitlement"("p_actor" "uuid", "p_target" "uuid", "p_plan_id" "text", "p_duration_days" integer, "p_reason" "text", "p_request_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."admin_set_user_entitlement"("p_actor" "uuid", "p_target" "uuid", "p_plan_id" "text", "p_duration_days" integer, "p_reason" "text", "p_request_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_user_entitlement"("p_actor" "uuid", "p_target" "uuid", "p_plan_id" "text", "p_duration_days" integer, "p_reason" "text", "p_request_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_user_role"("p_actor" "uuid", "p_target" "uuid", "p_new_role" "text", "p_reason" "text", "p_request_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_user_role"("p_actor" "uuid", "p_target" "uuid", "p_new_role" "text", "p_reason" "text", "p_request_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."audit_user_role_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."audit_user_role_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."audit_user_role_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."has_active_entitlement"("p_user_id" "uuid", "p_plan_id" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."has_active_entitlement"("p_user_id" "uuid", "p_plan_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_active_entitlement"("p_user_id" "uuid", "p_plan_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."has_active_subscription"("p_user_id" "uuid", "p_tier" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."has_active_subscription"("p_user_id" "uuid", "p_tier" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_active_subscription"("p_user_id" "uuid", "p_tier" "text") TO "service_role";


















GRANT ALL ON TABLE "public"."admin_approval_requests" TO "anon";
GRANT ALL ON TABLE "public"."admin_approval_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_approval_requests" TO "service_role";



GRANT ALL ON TABLE "public"."admin_audit_events" TO "anon";
GRANT ALL ON TABLE "public"."admin_audit_events" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_audit_events" TO "service_role";



GRANT ALL ON TABLE "public"."admin_incidents" TO "anon";
GRANT ALL ON TABLE "public"."admin_incidents" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_incidents" TO "service_role";



GRANT ALL ON TABLE "public"."admin_operator_capabilities" TO "anon";
GRANT ALL ON TABLE "public"."admin_operator_capabilities" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_operator_capabilities" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."auth_security_audit_log" TO "anon";
GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."auth_security_audit_log" TO "authenticated";
GRANT ALL ON TABLE "public"."auth_security_audit_log" TO "service_role";



GRANT ALL ON TABLE "public"."challenge_drafts" TO "anon";
GRANT ALL ON TABLE "public"."challenge_drafts" TO "authenticated";
GRANT ALL ON TABLE "public"."challenge_drafts" TO "service_role";



GRANT ALL ON TABLE "public"."challenge_releases" TO "anon";
GRANT ALL ON TABLE "public"."challenge_releases" TO "authenticated";
GRANT ALL ON TABLE "public"."challenge_releases" TO "service_role";



GRANT ALL ON TABLE "public"."email_outbox" TO "anon";
GRANT ALL ON TABLE "public"."email_outbox" TO "authenticated";
GRANT ALL ON TABLE "public"."email_outbox" TO "service_role";



GRANT ALL ON TABLE "public"."entitlements" TO "anon";
GRANT ALL ON TABLE "public"."entitlements" TO "authenticated";
GRANT ALL ON TABLE "public"."entitlements" TO "service_role";



GRANT ALL ON TABLE "public"."leaderboard" TO "anon";
GRANT ALL ON TABLE "public"."leaderboard" TO "authenticated";
GRANT ALL ON TABLE "public"."leaderboard" TO "service_role";



GRANT ALL ON TABLE "public"."payment_events" TO "anon";
GRANT ALL ON TABLE "public"."payment_events" TO "authenticated";
GRANT ALL ON TABLE "public"."payment_events" TO "service_role";



GRANT ALL ON TABLE "public"."payment_orders" TO "anon";
GRANT ALL ON TABLE "public"."payment_orders" TO "authenticated";
GRANT ALL ON TABLE "public"."payment_orders" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT UPDATE("updated_at") ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("display_name") ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("avatar_url") ON TABLE "public"."profiles" TO "authenticated";



GRANT ALL ON TABLE "public"."submissions" TO "anon";
GRANT ALL ON TABLE "public"."submissions" TO "authenticated";
GRANT ALL ON TABLE "public"."submissions" TO "service_role";



GRANT ALL ON TABLE "public"."subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."user_roles" TO "anon";
GRANT ALL ON TABLE "public"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_roles" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































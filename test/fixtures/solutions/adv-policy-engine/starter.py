"""
ABAC Policy Evaluation Engine Entry Point
Coordinates request parsing, policy validation, rule evaluation, and Deny-Overrides decision resolution.
"""
from request_sanitizer import sanitize_request_context
from policy_validator import validate_policy_rule
from rule_evaluator import evaluate_rule
from decision_engine import DecisionEngine
from audit_logger import AuditLogger

def evaluate_access_policy(policies, request_context):
    """
    Evaluates Attribute-Based Access Control (ABAC) policies enforcing Deny-Overrides.
    policies: list of {effect, principal, action, resource, condition}
    request_context: dict of request attributes (principal, action, resource, ip, mfa, etc.)
    Returns: {"decision": "ALLOW" | "DENY", "matched_rule_count": int}
    """
    is_valid, sanitized_req = sanitize_request_context(request_context)
    if not is_valid or not isinstance(policies, list):
        return {"decision": "DENY", "matched_rule_count": 0}

    engine = DecisionEngine()
    audit = AuditLogger()

    for idx, policy in enumerate(policies):
        valid_policy, norm_policy = validate_policy_rule(policy)
        if not valid_policy:
            continue

        if evaluate_rule(norm_policy, sanitized_req):
            engine.record_match(norm_policy["effect"])
            audit.log_match(idx, norm_policy["effect"])

    decision, count = engine.resolve_decision()
    audit.log_decision(decision, count)

    return {"decision": decision, "matched_rule_count": count}

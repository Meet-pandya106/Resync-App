"""
Policy Rule Validator
Validates structure and schema of policy definitions.
"""

def validate_policy_rule(policy):
    if not isinstance(policy, dict):
        return False, None
    
    effect = str(policy.get("effect", "")).upper()
    if effect not in ("ALLOW", "DENY"):
        return False, None
    
    normalized = {
        "effect": effect,
        "principal": str(policy.get("principal", "*")),
        "action": str(policy.get("action", "*")),
        "resource": str(policy.get("resource", "*")),
        "condition": policy.get("condition") if isinstance(policy.get("condition"), dict) else {}
    }
    return True, normalized

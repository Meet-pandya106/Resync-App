"""
Rule Evaluation Coordinator
Evaluates a single policy against request context using subject, pattern, and condition engines.
"""
from subject_resolver import resolve_subject_match
from pattern_matcher import match_pattern
from condition_evaluator import evaluate_conditions

def evaluate_rule(policy, request_context):
    if not resolve_subject_match(policy["principal"], request_context["principal"]):
        return False
    if not match_pattern(policy["action"], request_context["action"]):
        return False
    if not match_pattern(policy["resource"], request_context["resource"]):
        return False
    if not evaluate_conditions(policy["condition"], request_context):
        return False
    return True

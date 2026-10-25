"""
Condition Evaluator
Evaluates context predicates against request attributes.
"""

def evaluate_conditions(condition_dict, request_context):
    if not condition_dict:
        return True
    if not isinstance(request_context, dict):
        return False
    
    for key, expected_val in condition_dict.items():
        if key not in request_context:
            return False
        if request_context[key] != expected_val:
            return False
    return True

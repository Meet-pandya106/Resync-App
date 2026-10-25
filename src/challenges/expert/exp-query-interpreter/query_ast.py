"""
Query AST Tree Matcher Module
Recursively traverses boolean operators ($and, $or) and dispatches field conditions.
"""
from safe_evaluator import evaluate_operator

def match_record_ast(record, ast_node):
    """
    Recursively tests a single record against an AST query specification.
    Returns: bool (True if record satisfies query, False otherwise)
    """
    if not isinstance(ast_node, dict):
        return True

    for key, val in ast_node.items():
        if key == "$and":
            if not isinstance(val, list):
                return False
            if not all(match_record_ast(record, sub) for sub in val):
                return False
        elif key == "$or":
            if not isinstance(val, list):
                return False
            if not any(match_record_ast(record, sub) for sub in val):
                return False
        else:
            # Field condition
            field_name = key
            record_val = record.get(field_name)

            if isinstance(val, dict):
                # Operator dictionary: e.g. {"$eq": "active", "$gt": 80}
                for op, target in val.items():
                    if not evaluate_operator(op, target, record_val):
                        return False
            else:
                # Direct equality match
                if record_val != val:
                    return False

    return True

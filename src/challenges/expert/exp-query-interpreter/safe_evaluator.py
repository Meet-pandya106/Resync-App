"""
Safe Leaf Operator Evaluator Module
Executes relational and pattern matching operators without using eval() or exec().
"""
import re

def evaluate_operator(op, target, record_val):
    """
    Evaluates a single relational or membership operator against a field value.
    Operators:
    - $eq: exact equality
    - $gt: strictly greater than
    - $in: membership in collection
    - $regex: regex pattern match over string representation
    """
    if op == "$eq":
        return record_val == target
    elif op == "$gt":
        if record_val is None or target is None:
            return False
        return record_val > target
    elif op == "$in":
        if not isinstance(target, (list, tuple, set)):
            return False
        return record_val in target
    elif op == "$regex":
        if record_val is None:
            return False
        try:
            return re.search(str(target), str(record_val)) is not None
        except re.error:
            return False
    return False

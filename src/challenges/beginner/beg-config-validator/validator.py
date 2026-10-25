"""
Field Constraint Validator Module
Enforces strict type checks, boundary invariants, and default value population.
"""

def validate_field(field_name, field_spec, value):
    """
    Validates a single field value against its schema specification.
    Returns (is_valid, processed_value).
    """
    expected_type = field_spec.get("type")
    
    if expected_type == "bool":
        if not isinstance(value, bool):
            return False, None
    elif expected_type == "int":
        # Guard: In Python, bool is a subclass of int, so isinstance(True, int) is True!
        if isinstance(value, bool) or not isinstance(value, int):
            return False, None
        min_val = field_spec.get("min")
        max_val = field_spec.get("max")
        if min_val is not None and value < min_val:
            return False, None
        if max_val is not None and value > max_val:
            return False, None
    elif expected_type == "str":
        if not isinstance(value, str):
            return False, None
            
    return True, value

"""
Type Coercion Module
Safely converts text cell representations into typed floating point numbers.
"""

def coerce_to_float(val):
    """
    Attempts to coerce value to float.
    Returns (True, float_val) on success, or (False, None) on parsing failure.
    """
    try:
        if val is None or val == "":
            return False, None
        return True, float(val)
    except (ValueError, TypeError):
        return False, None

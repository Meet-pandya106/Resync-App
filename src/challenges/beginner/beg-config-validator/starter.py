"""
Schema Configuration Validator Entry Point
Coordinates schema parsing, prototype safety checks, and field validation.
"""
from schema_parser import check_prototype_safety
from validator import validate_field

def validate_config(schema, config):
    """
    Validates a config dict against schema specifications.
    Returns (True, cleaned_dict) or (False, None).
    """
    if not isinstance(schema, dict) or not isinstance(config, dict):
        return (False, None)

    # 1. Prototype safety guard
    if not check_prototype_safety(config) or not check_prototype_safety(schema):
        return (False, None)

    cleaned = {}
    for key, spec in schema.items():
        if key not in config:
            if spec.get("required"):
                return (False, None)
            if "default" in spec:
                cleaned[key] = spec["default"]
            continue
        is_valid, val = validate_field(key, spec, config[key])
        if not is_valid:
            return (False, None)
        cleaned[key] = val
    return (True, cleaned)

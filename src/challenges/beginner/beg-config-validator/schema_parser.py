"""
Schema & Prototype Safety Guard Module
Responsible for detecting dangerous prototype-pollution keys
and parsing schema specifications.
"""

FORBIDDEN_KEYS = {"__proto__", "constructor", "prototype"}

def check_prototype_safety(data):
    """
    Recursively inspects dict keys to reject prototype-pollution properties.
    Returns True if safe, False if forbidden key is present.
    """
    if isinstance(data, dict):
        for k, v in data.items():
            if str(k) in FORBIDDEN_KEYS:
                return False
            if isinstance(v, (dict, list)):
                if not check_prototype_safety(v):
                    return False
    elif isinstance(data, list):
        for item in data:
            if not check_prototype_safety(item):
                return False
    return True

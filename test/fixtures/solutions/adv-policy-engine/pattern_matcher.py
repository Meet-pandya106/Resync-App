"""
Pattern Matching Engine
Wildcard pattern matcher for action and resource URIs.
"""

def match_pattern(pattern, target):
    if not isinstance(pattern, str) or not isinstance(target, str):
        return False
    if pattern == "*" or pattern == target:
        return True
    if pattern.endswith("*"):
        return target.startswith(pattern[:-1])
    if pattern.startswith("*"):
        return target.endswith(pattern[1:])
    return False

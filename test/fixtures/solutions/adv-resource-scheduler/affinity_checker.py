"""
Anti-Affinity Isolation Checker Module
Enforces co-location constraints between tasks sharing anti-affinity tags.
"""

def check_anti_affinity(node_state, task):
    tag = task.get("anti_affinity_tag")
    if tag and tag in node_state.get("tags", set()):
        return False
    return True

"""
Resource Quota Guard Module
Checks CPU and RAM headroom on candidate nodes.
"""

def check_resource_quota(node_state, task):
    if node_state.get("cpu", 0) < task.get("cpu", 0):
        return False
    if node_state.get("ram", 0) < task.get("ram", 0):
        return False
    return True

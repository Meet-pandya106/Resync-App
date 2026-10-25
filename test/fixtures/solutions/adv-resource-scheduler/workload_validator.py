"""
Workload Validator Module
Validates input structures for cluster nodes and task lists.
"""

def validate_workload_input(nodes, tasks):
    if not isinstance(nodes, dict) or not isinstance(tasks, list):
        return False, {}, []
    
    clean_nodes = {}
    for nid, caps in nodes.items():
        if isinstance(caps, dict):
            clean_nodes[str(nid)] = {
                "cpu": max(0, int(caps.get("cpu", 0))),
                "ram": max(0, int(caps.get("ram", 0)))
            }
            
    clean_tasks = []
    for t in tasks:
        if isinstance(t, dict) and "task_id" in t:
            clean_tasks.append({
                "task_id": str(t["task_id"]),
                "cpu": max(0, int(t.get("cpu", 0))),
                "ram": max(0, int(t.get("ram", 0))),
                "anti_affinity_tag": t.get("anti_affinity_tag")
            })
            
    return True, clean_nodes, clean_tasks

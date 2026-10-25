"""
Best-Fit Selector Engine Module
Selects node leaving minimal CPU slack after allocation with alphabetical tie-breaking.
"""
from candidate_filter import filter_candidate_nodes

def select_best_fit_node(cluster_state, task):
    candidates = filter_candidate_nodes(cluster_state, task)
    if not candidates:
        return None

    task_cpu = task.get("cpu", 0)
    scored = []
    for nid in candidates:
        state = cluster_state[nid]
        slack = state["cpu"] - task_cpu
        scored.append((slack, nid))

    # Sort ascending by remaining CPU (Best-Fit), then node_id for deterministic stability
    scored.sort(key=lambda s: (s[0], s[1]))
    return scored[0][1]

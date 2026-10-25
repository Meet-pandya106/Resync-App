"""
Best-Fit Selector Engine Module
Selects node leaving minimal CPU slack after allocation with alphabetical tie-breaking.
"""
from candidate_filter import filter_candidate_nodes

def select_best_fit_node(cluster_state, task):
    # TODO (Learner):
    # 1. Filter candidate nodes via filter_candidate_nodes(cluster_state, task).
    # 2. If no candidates, return None.
    # 3. For each candidate node, compute CPU slack: cluster_state[nid]["cpu"] - task["cpu"].
    # 4. Sort candidates by (slack ASC, nid ASC) to enforce deterministic Best-Fit bin packing.
    # 5. Return the winning node identifier.
    return None

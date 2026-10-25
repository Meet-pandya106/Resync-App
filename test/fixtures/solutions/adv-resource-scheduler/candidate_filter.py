"""
Candidate Filter Module
Filters candidate nodes satisfying both quota and anti-affinity invariants.
"""
from quota_guard import check_resource_quota
from affinity_checker import check_anti_affinity

def filter_candidate_nodes(cluster_state, task):
    eligible = []
    for node_id, state in cluster_state.items():
        if check_resource_quota(state, task) and check_anti_affinity(state, task):
            eligible.append(node_id)
    return eligible

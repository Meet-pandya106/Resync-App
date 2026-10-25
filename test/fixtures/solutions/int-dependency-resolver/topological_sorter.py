"""
Topological Sorter Module
Implements Kahn's algorithm with deterministic lexicographical ordering and cycle detection.
"""
import heapq

def kahn_topological_sort(all_nodes, dependents_map, in_degree_map):
    """
    Executes topological sort with min-heap for deterministic tie-breaking.
    Returns: (True, order_list) if DAG, or (False, cycle_nodes) if circular deadlock.
    """
    in_degree = dict(in_degree_map)
    ready_queue = [n for n in all_nodes if in_degree[n] == 0]
    heapq.heapify(ready_queue)

    order = []
    while ready_queue:
        current = heapq.heappop(ready_queue)
        order.append(current)
        for dependent in dependents_map.get(current, []):
            in_degree[dependent] -= 1
            if in_degree[dependent] == 0:
                heapq.heappush(ready_queue, dependent)

    if len(order) == len(all_nodes):
        return True, order

    # Cycle detected: return all nodes that could not be resolved
    unresolved = [n for n in all_nodes if in_degree[n] > 0]
    return False, sorted(unresolved)

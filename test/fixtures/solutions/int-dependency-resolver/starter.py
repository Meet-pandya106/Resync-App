"""
DAG Dependency Resolver Entry Point
Resolves deterministic package build orders or flags cyclic deadlocks.
"""
from dependency_validator import validate_dependency_graph
from graph_builder import build_graph_model
from cycle_detector import detect_cycles
from topological_sorter import kahn_topological_sort

def resolve_build_order(dependency_graph):
    """
    Computes deterministic topological build order or detects circular dependency deadlock.
    Returns: (True, order_list) or (False, cycle_nodes)
    """
    is_valid, normalized, self_cycles = validate_dependency_graph(dependency_graph)
    if not is_valid:
        return False, []

    if self_cycles:
        return False, self_cycles

    # Build node set, dependents map, and in-degree counts
    all_nodes, dependents, in_degree = build_graph_model(normalized)
    if not all_nodes:
        return True, []

    # Cycle pre-check via depth-first search
    has_cycle, cycle_nodes = detect_cycles(all_nodes, normalized)
    if has_cycle:
        return False, sorted(list(cycle_nodes))

    # Execute Kahn's algorithm with deterministic tie-breaking
    return kahn_topological_sort(all_nodes, dependents, in_degree)

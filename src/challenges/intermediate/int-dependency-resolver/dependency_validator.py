"""
Dependency Graph Input Validator Module
Validates dependency declarations, catches direct self-dependencies, and normalizes node IDs.
"""

def validate_dependency_graph(dependency_graph):
    """
    Validates the structure of the incoming dependency graph:
    - Must be a dictionary.
    - Keys and dependency elements must be string convertible.
    - Catches direct self-dependencies (e.g. node A depending on node A).
    
    Returns: (is_valid, normalized_graph, direct_self_cycles)
    """
    if not isinstance(dependency_graph, dict):
        return False, {}, []

    normalized = {}
    direct_cycles = []

    for node, deps in dependency_graph.items():
        if node is None:
            continue
        node_str = str(node).strip()
        if not node_str:
            continue

        clean_deps = []
        if isinstance(deps, (list, tuple, set)):
            for d in deps:
                if d is None:
                    continue
                d_str = str(d).strip()
                if d_str == node_str:
                    direct_cycles.append(node_str)
                elif d_str:
                    clean_deps.append(d_str)

        normalized[node_str] = clean_deps

    return True, normalized, sorted(list(set(direct_cycles)))

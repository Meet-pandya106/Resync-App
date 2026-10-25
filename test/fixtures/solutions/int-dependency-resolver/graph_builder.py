"""
Graph Model Builder Module
Normalizes dependency definitions, calculates in-degrees, and creates adjacency lists.
"""

def build_graph_model(dependency_graph):
    """
    Builds forward and reverse adjacency maps along with in-degrees.
    dependency_graph: {node: [deps_that_must_build_before_node]}
    Returns: (all_nodes, dependents_map, in_degree_map)
    """
    if not isinstance(dependency_graph, dict):
        return [], {}, {}

    all_nodes = set(dependency_graph.keys())
    for deps in dependency_graph.values():
        if isinstance(deps, (list, set, tuple)):
            all_nodes.update(deps)

    # dependents_map: dep -> list of nodes waiting on dep
    dependents = {n: [] for n in all_nodes}
    in_degree = {n: 0 for n in all_nodes}

    for node, deps in dependency_graph.items():
        if isinstance(deps, (list, set, tuple)):
            for d in deps:
                dependents[d].append(node)
                in_degree[node] += 1

    return sorted(all_nodes), dependents, in_degree

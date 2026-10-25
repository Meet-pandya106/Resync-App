"""
Cycle Detector Module
Performs depth-first search (DFS) with 3-color traversal to identify circular deadlocks.
"""

WHITE = 0  # Unvisited
GRAY = 1   # Visiting (in current recursion stack)
BLACK = 2  # Visited

def detect_cycles(all_nodes, dependency_graph):
    """
    Checks if a directed graph contains any directed cycles using DFS.
    dependency_graph: {node: [deps_that_must_build_before_node]}
    Returns: (has_cycle, cycle_node_set)
    """
    color = {n: WHITE for n in all_nodes}
    cycle_nodes = set()

    # In dependency_graph, edge is: dependency -> node
    # Let's build forward graph: dependency -> [dependents]
    adj = {n: [] for n in all_nodes}
    for node, deps in dependency_graph.items():
        for d in deps:
            if d in adj:
                adj[d].append(node)

    def dfs(u, path):
        color[u] = GRAY
        path.append(u)

        for v in adj.get(u, []):
            if color[v] == GRAY:
                # Cycle found!
                cycle_idx = path.index(v)
                cycle_nodes.update(path[cycle_idx:])
            elif color[v] == WHITE:
                dfs(v, path)

        path.pop()
        color[u] = BLACK

    for node in sorted(all_nodes):
        if color[node] == WHITE:
            dfs(node, [])

    return len(cycle_nodes) > 0, cycle_nodes

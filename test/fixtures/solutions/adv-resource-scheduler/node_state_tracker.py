"""
Node State Tracker Module
Maintains dynamic cluster capacity and scheduled tags.
"""

class NodeStateTracker:
    def __init__(self, nodes_dict):
        self.state = {}
        for nid, caps in nodes_dict.items():
            self.state[nid] = {
                "cpu": caps.get("cpu", 0),
                "ram": caps.get("ram", 0),
                "tags": set(),
                "tasks": []
            }

    def get_node(self, node_id):
        return self.state.get(node_id)

    def allocate(self, node_id, task):
        node = self.state[node_id]
        node["cpu"] -= task["cpu"]
        node["ram"] -= task["ram"]
        tag = task.get("anti_affinity_tag")
        if tag:
            node["tags"].add(tag)
        node["tasks"].append(task["task_id"])

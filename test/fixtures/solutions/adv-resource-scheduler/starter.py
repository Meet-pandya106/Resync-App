"""
Multi-Tenant Resource Scheduler Entry Point
Coordinates container workload placement across cluster nodes with Best-Fit bin-packing and anti-affinity isolation.
"""
from workload_validator import validate_workload_input
from node_state_tracker import NodeStateTracker
from best_fit_selector import select_best_fit_node
from allocation_journal import AllocationJournal
from scheduler_metrics import SchedulerMetrics

def schedule_workload(nodes, tasks):
    """
    Schedules tasks onto nodes using Best-Fit multi-dimensional bin packing and anti-affinity rules.
    Returns: {"placements": dict, "unassigned": list}
    """
    valid, clean_nodes, clean_tasks = validate_workload_input(nodes, tasks)
    if not valid:
        return {"placements": {}, "unassigned": []}

    tracker = NodeStateTracker(clean_nodes)
    metrics = SchedulerMetrics()
    journal = AllocationJournal(metrics)

    for task in clean_tasks:
        chosen_node = select_best_fit_node(tracker.state, task)
        if chosen_node is not None:
            tracker.allocate(chosen_node, task)
            journal.record_success(task["task_id"], chosen_node)
        else:
            journal.record_failure(task["task_id"])

    return journal.get_result()

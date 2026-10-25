"""
Allocation Journal Module
Records placement history and manages transaction state.
"""
from scheduler_metrics import SchedulerMetrics

class AllocationJournal:
    def __init__(self, metrics=None):
        self.placements = {}
        self.unassigned = []
        self.metrics = metrics or SchedulerMetrics()

    def record_success(self, task_id, node_id):
        self.placements[task_id] = node_id
        self.metrics.record_placement()

    def record_failure(self, task_id):
        self.unassigned.append(task_id)
        self.metrics.record_unassigned()

    def get_result(self):
        return {
            "placements": self.placements,
            "unassigned": self.unassigned
        }

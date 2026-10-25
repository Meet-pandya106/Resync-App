"""
Scheduler Metrics Module
Tracks cluster utilization, task counts, and fragmentation metrics.
"""

class SchedulerMetrics:
    def __init__(self):
        self.placements_count = 0
        self.unassigned_count = 0

    def record_placement(self):
        self.placements_count += 1

    def record_unassigned(self):
        self.unassigned_count += 1

"""
Sample Telemetry Module
Tracks distribution statistics (min, max, mean, count) over stream observations.
"""

class SampleTelemetry:
    def __init__(self, samples):
        self.count = len(samples)
        self.min_val = min(samples) if samples else None
        self.max_val = max(samples) if samples else None
        self.mean_val = (sum(samples) / self.count) if self.count > 0 else None

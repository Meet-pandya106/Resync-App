"""
Audit Journal Module
Logs ingestion chunk count, sample volume, and evaluation checkpoints.
"""

class AuditJournal:
    def __init__(self):
        self.records = []

    def log_snapshot(self, sample_count, quantiles_dict):
        self.records.append({
            "count": sample_count,
            "quantiles": quantiles_dict
        })

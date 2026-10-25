"""
Audit Journal Module
Maintains ordered audit event logs and processing sequence numbers.
"""

class AuditJournal:
    """
    Append-only journal recording all processing admissions and status outcomes.
    """
    def __init__(self):
        self.entries = []
        self.processed_count = 0
        self.duplicate_count = 0

    def record_event(self, key, status, timestamp):
        seq = len(self.entries) + 1
        entry = {
            "seq": seq,
            "idempotency_key": key,
            "status": status,
            "timestamp": timestamp,
        }
        self.entries.append(entry)
        if status == "PROCESSED":
            self.processed_count += 1
        elif status == "DUPLICATE":
            self.duplicate_count += 1
        return entry

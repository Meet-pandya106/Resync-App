"""
Policy Decision Audit Logger
Maintains telemetry and event trail of evaluated policies and decisions.
"""

class AuditLogger:
    def __init__(self):
        self.events = []
    
    def log_match(self, policy_id, effect):
        self.events.append({"event": "match", "id": policy_id, "effect": effect})
    
    def log_decision(self, decision, matched_count):
        self.events.append({"event": "decision", "decision": decision, "count": matched_count})
        return len(self.events)

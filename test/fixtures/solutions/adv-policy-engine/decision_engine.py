"""
ABAC Decision Engine
Computes final authorization verdict enforcing Deny-Overrides logic.
"""

class DecisionEngine:
    def __init__(self):
        self.matched_count = 0
        self.has_allow = False
        self.has_deny = False
    
    def record_match(self, effect):
        self.matched_count += 1
        if effect == "DENY":
            self.has_deny = True
        elif effect == "ALLOW":
            self.has_allow = True
    
    def resolve_decision(self):
        # Deny-Overrides: Any matching DENY overrides all ALLOWs
        if self.has_deny or not self.has_allow:
            return "DENY", self.matched_count
        return "ALLOW", self.matched_count

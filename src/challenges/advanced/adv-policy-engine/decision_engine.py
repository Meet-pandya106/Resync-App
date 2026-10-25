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
        # TODO (Learner):
        # 1. Increment self.matched_count.
        # 2. If effect is "DENY", set self.has_deny = True.
        # 3. If effect is "ALLOW", set self.has_allow = True.
        pass
    
    def resolve_decision(self):
        # TODO (Learner):
        # Enforce Deny-Overrides resolution:
        # - If self.has_deny is True, return "DENY".
        # - Else if self.has_allow is True, return "ALLOW".
        # - Otherwise (no matches), return default "DENY".
        return "DENY"

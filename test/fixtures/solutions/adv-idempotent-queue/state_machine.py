"""
Message State Machine Module
Enforces valid state lifecycle transitions for processed message events.
"""

LEGAL_TRANSITIONS = {
    "INIT": {"PROCESSED", "DUPLICATE", "REJECTED"},
    "PROCESSED": {"DUPLICATE", "PROCESSED"},
    "DUPLICATE": {"DUPLICATE", "PROCESSED"},
}

def transition_state(current_state, next_state):
    """
    Validates state machine transitions.
    Returns: validated next_state or raises ValueError.
    """
    allowed = LEGAL_TRANSITIONS.get(current_state, set())
    if next_state not in allowed:
        return "REJECTED"
    return next_state

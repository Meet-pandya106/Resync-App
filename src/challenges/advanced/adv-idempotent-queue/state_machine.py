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
    # TODO (Learner):
    # Lookup allowed states in LEGAL_TRANSITIONS for current_state.
    # If next_state not in allowed, raise ValueError(f"Illegal transition from {current_state} to {next_state}").
    # Return next_state.
    return next_state

"""
Exponential Backoff Calculation Module
Calculates deterministic retry delays for transient failure recovery.
"""

def compute_attempt_delay(attempt_number, base_delay_sec):
    """
    Calculates exponential delay for a retry step:
    delay = base_delay_sec * (2 ** (attempt_number - 1))
    """
    # TODO (Learner):
    # If attempt_number < 1, return 0.0.
    # Otherwise return float(base_delay_sec * (2 ** (attempt_number - 1))).
    return 0.0

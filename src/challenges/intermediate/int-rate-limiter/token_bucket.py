"""
Token Bucket Core Algorithm
Handles continuous token refills, capacity caps, and atomic token consumption.
"""

def consume_tokens(current_tokens, last_timestamp, current_timestamp, cost, capacity, refill_rate):
    """
    Refills tokens based on elapsed time and attempts to consume 'cost' tokens.
    Guards:
    - cost <= 0 is rejected (invalid or exploit attempt)
    Returns: (is_allowed, updated_tokens, updated_timestamp)
    """
    # TODO (Learner):
    # 1. Reject non-positive costs (cost <= 0) immediately: return False, current_tokens, current_timestamp
    # 2. Calculate elapsed time: max(0.0, float(current_timestamp) - float(last_timestamp))
    # 3. Refill tokens: min(float(capacity), float(current_tokens) + elapsed * float(refill_rate))
    # 4. If refilled >= cost: return True, refilled - cost, current_timestamp
    # 5. Otherwise: return False, refilled, current_timestamp
    return False, current_tokens, current_timestamp

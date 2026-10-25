"""
Message Deduplication Evaluator Module
Determines message novelty versus replay within sliding deduplication time windows.
"""

def check_deduplication_window(timestamp, last_processed_time, window_seconds):
    """
    Evaluates whether an incoming event is a duplicate within the sliding window.
    Condition for DUPLICATE:
      last_processed_time is not None and (timestamp - last_processed_time) <= window_seconds.
    Returns: status ("PROCESSED" or "DUPLICATE")
    """
    # TODO (Learner):
    # 1. If last_processed_time is None, return "PROCESSED".
    # 2. Compute delta = float(timestamp) - float(last_processed_time).
    # 3. If delta <= float(window_seconds), return "DUPLICATE".
    # 4. Otherwise return "PROCESSED".
    return "PROCESSED"

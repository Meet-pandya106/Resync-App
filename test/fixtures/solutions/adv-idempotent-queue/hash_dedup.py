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
    if last_processed_time is None:
        return "PROCESSED"

    delta = float(timestamp) - float(last_processed_time)
    if delta <= float(window_seconds):
        return "DUPLICATE"
    return "PROCESSED"

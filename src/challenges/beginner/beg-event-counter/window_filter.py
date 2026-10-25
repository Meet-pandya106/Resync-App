"""
Window Filtering & Aggregation Module
Filters event timestamps within [window_start, window_end] and groups by event type.
"""

def is_within_window(timestamp, window_start, window_end):
    """
    Checks if a timestamp falls within inclusive bounds [window_start, window_end].
    """
    if not isinstance(timestamp, (int, float)):
        return False
    return window_start <= timestamp <= window_end

def group_by_type(events):
    """
    Aggregates a count of events grouped by their 'type' attribute.
    Returns: dict of {type_str: count}
    """
    counts = {}
    for ev in events:
        t = str(ev.get("type", "UNKNOWN"))
        counts[t] = counts.get(t, 0) + 1
    return counts

"""
Rolling Window Event Counter Entry Point
Coordinates event deduplication, window filtering, and type aggregation.
"""
from deduplicator import deduplicate_events
from window_filter import is_within_window, group_by_type

def count_events_in_window(events, window_start, window_end):
    """
    Counts and deduplicates telemetry events within [window_start, window_end].
    Returns: {"total": int, "by_type": dict}
    """
    if not isinstance(events, list) or window_start > window_end:
        return {"total": 0, "by_type": {}}

    # 1. Deduplicate by event_id keeping earliest timestamp
    unique_events = deduplicate_events(events)

    # TODO: Filter unique_events using is_within_window(ts, window_start, window_end)
    # TODO: Aggregate filtered events using group_by_type
    # TODO: Return {"total": len(in_window), "by_type": by_type}
    pass

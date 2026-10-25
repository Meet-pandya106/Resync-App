"""
Event Deduplicator Module
Deduplicates incoming telemetry streams by event_id, keeping the earliest timestamp.
"""

def deduplicate_events(events):
    """
    Deduplicates events by event_id, preserving the earliest timestamp record.
    Returns: list of unique event dicts.
    """
    if not isinstance(events, list):
        return []

    earliest = {}
    for ev in events:
        if not isinstance(ev, dict):
            continue
        eid = ev.get("event_id")
        ts = ev.get("timestamp")
        if eid is None or ts is None:
            continue
        if eid not in earliest or ts < earliest[eid].get("timestamp", float("inf")):
            earliest[eid] = ev

    return list(earliest.values())

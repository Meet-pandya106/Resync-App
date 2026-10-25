"""
Kill-Chain Stage Matcher Module
Finds chronological stage progressions within max temporal window bounds.
"""

def detect_kill_chain_subsequence(events, stages, max_window_seconds):
    """
    Searches for a subsequence of events that matches the required stage order:
    1. Stages appear in strictly ascending chronological order (t_{i+1} > t_i)
    2. Total duration (end_ts - start_ts) <= max_window_seconds
    Returns: (is_matched, time_span_seconds)
    """
    if not events or not stages:
        return False, None

    k = len(stages)

    def search(stage_idx, event_idx, chain_start_ts, last_ts):
        if stage_idx == k:
            span = last_ts - chain_start_ts
            if span <= max_window_seconds:
                return True, span
            return False, None

        target_stage = stages[stage_idx]
        for i in range(event_idx, len(events)):
            ev = events[i]
            if ev.get("stage") == target_stage:
                ts = ev.get("timestamp")
                if stage_idx == 0:
                    matched, span = search(1, i + 1, ts, ts)
                    if matched:
                        return True, span
                else:
                    if ts > last_ts:
                        if (ts - chain_start_ts) <= max_window_seconds:
                            matched, span = search(stage_idx + 1, i + 1, chain_start_ts, ts)
                            if matched:
                                return True, span
        return False, None

    return search(0, 0, None, None)

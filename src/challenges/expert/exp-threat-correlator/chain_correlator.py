"""
Threat Event Correlator Module
Aggregates telemetry by actor IP, sorts event sequences, and correlates multi-stage alerts.
"""
from collections import defaultdict
from stage_detector import detect_kill_chain_subsequence

def correlate_events(events, correlation_rules):
    """
    Groups events per actor_ip, sorts events chronologically, and checks for kill-chain progression.
    Returns: list of alert dicts
    """
    if not isinstance(events, list) or not isinstance(correlation_rules, dict):
        return []

    stages = correlation_rules.get("stages", [])
    max_window = correlation_rules.get("max_window_seconds", 0)

    # Group by actor_ip
    grouped = defaultdict(list)
    for ev in events:
        if isinstance(ev, dict) and "actor_ip" in ev and "timestamp" in ev and "stage" in ev:
            grouped[ev["actor_ip"]].append(ev)

    alerts = []
    # Evaluate each actor
    for actor_ip in sorted(grouped.keys()):
        actor_events = grouped[actor_ip]
        # Sort chronologically by timestamp
        actor_events.sort(key=lambda e: e["timestamp"])

        matched, span = detect_kill_chain_subsequence(actor_events, stages, max_window)
        if matched:
            alerts.append({
                "actor_ip": actor_ip,
                "stages_matched": list(stages),
                "time_span_seconds": span
            })

    return alerts

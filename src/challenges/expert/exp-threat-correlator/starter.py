"""
Multi-Stage Cyber Kill-Chain Threat Correlator Entry Point
Correlates security telemetry events across heterogeneous sources to detect coordinated attacks.
"""
from chain_correlator import correlate_events

def correlate_threat_signals(events, correlation_rules):
    """
    Detects temporal kill-chain sequences across security telemetry.
    Returns: list of alert dicts [{"actor_ip", "stages_matched", "time_span_seconds"}]
    """
    if not isinstance(events, list) or not isinstance(correlation_rules, dict):
        return []

    return correlate_events(events, correlation_rules)

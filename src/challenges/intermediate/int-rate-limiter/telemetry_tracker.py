"""
Rate Limiter Telemetry & Metrics Tracker Module
Records real-time traffic statistics, consumption volume, and rejection rates.
"""

class TelemetryTracker:
    """
    Accumulates runtime operational metrics for the rate limiting pipeline.
    """
    def __init__(self):
        self.total_requests = 0
        self.allowed_count = 0
        self.denied_count = 0
        self.tokens_consumed = 0.0

    def record_decision(self, allowed, cost):
        """
        Updates counters following an admission control decision.
        """
        self.total_requests += 1
        if allowed:
            self.allowed_count += 1
            self.tokens_consumed += float(cost)
        else:
            self.denied_count += 1

    def snapshot(self):
        """
        Returns an immutable summary snapshot of accumulated metrics.
        """
        return {
            "total_requests": self.total_requests,
            "allowed_count": self.allowed_count,
            "denied_count": self.denied_count,
            "tokens_consumed": round(self.tokens_consumed, 4),
        }

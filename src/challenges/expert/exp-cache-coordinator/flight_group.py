"""
Single-Flight Request Coalescing Group
Ensures that concurrent reads for an un-cached key are deduplicated into a single flight.
"""

class FlightGroup:
    def __init__(self, window_seconds=0.5):
        self.window_seconds = window_seconds
        self._flights = {}

    def get_active_flight(self, key, current_timestamp):
        """
        Returns the coalesced result if an in-flight request was launched within
        the flight window: current_timestamp - leader_ts <= window_seconds.
        """
        if key in self._flights:
            flight = self._flights[key]
            if 0 <= (current_timestamp - flight["leader_ts"]) <= self.window_seconds:
                return True, flight["val"]
        return False, None

    def record_flight(self, key, current_timestamp, fetched_val):
        """Records the completion of a flight to coalesce concurrent follower requests."""
        self._flights[key] = {
            "leader_ts": current_timestamp,
            "val": fetched_val
        }

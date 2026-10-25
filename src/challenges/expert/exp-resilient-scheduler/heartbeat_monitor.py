"""
Heartbeat Lease Monitor Module
Tracks heartbeat timestamps and checks lease expiration validity.
"""

class HeartbeatLeaseMonitor:
    """
    Manages lease expiration deadlines for leader nodes.
    Lease is active if (timestamp - last_heartbeat) < lease_duration.
    """
    def __init__(self, lease_duration):
        self.lease_duration = lease_duration
        self.last_heartbeat_time = None

    def is_active(self, timestamp):
        """
        Returns True if lease has not expired at timestamp, False otherwise.
        """
        if self.last_heartbeat_time is None:
            return False
        return (timestamp - self.last_heartbeat_time) < self.lease_duration

    def record_heartbeat(self, timestamp):
        """
        Refreshes lease deadline to timestamp.
        """
        self.last_heartbeat_time = timestamp

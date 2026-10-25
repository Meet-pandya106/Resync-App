"""
Leader Election State Machine Module
Enforces term progression, lease renewal, and fencing token validation.
"""
from heartbeat_monitor import HeartbeatLeaseMonitor

class LeaderElectionFSM:
    """
    Finite state machine simulating lease-based distributed consensus.
    Guarantees monotonically increasing fencing tokens across terms.
    """
    def __init__(self, lease_duration):
        self.lease_monitor = HeartbeatLeaseMonitor(lease_duration)
        self.current_leader = None
        self.current_term = 0
        self.fencing_token = 0

    def process_heartbeat(self, node_id, timestamp):
        """
        Processes heartbeat: elects leader if vacant or expired, or renews active leader lease.
        """
        lease_active = self.lease_monitor.is_active(timestamp)

        if not lease_active or self.current_leader is None:
            # Elect new leader on lease lapse
            self.current_term += 1
            self.fencing_token = self.current_term
            self.current_leader = node_id
            self.lease_monitor.record_heartbeat(timestamp)
        elif self.current_leader == node_id:
            # Refresh lease for incumbent leader
            self.lease_monitor.record_heartbeat(timestamp)

    def process_mutation(self, node_id, token, value, timestamp):
        """
        Validates mutation against active leadership and fencing token.
        Returns: (is_accepted, value)
        """
        # If lease expired at mutation timestamp, leadership lapses immediately
        if not self.lease_monitor.is_active(timestamp):
            self.current_leader = None
            return False, value

        if node_id != self.current_leader or token != self.fencing_token:
            return False, value

        return True, value

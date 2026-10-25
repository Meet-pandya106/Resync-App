"""
Idempotency Ledger Store Module
Tracks processed timestamps per idempotency key, records payload hashes, and manages state mutations.
"""
from hash_dedup import check_deduplication_window
from replay_guard import detect_replay_conflict
from state_machine import transition_state

class IdempotencyLedger:
    """
    Maintains last-processed timestamps per key and commits state updates only for PROCESSED events.
    """
    def __init__(self, window_seconds):
        self.window_seconds = float(window_seconds)
        self.seen_keys = {}  # key -> last_timestamp
        self.payload_hashes = {}  # key -> sha256_hash

    def ingest(self, key, timestamp, payload=None):
        """
        Ingests an event, checks deduplication window and replay conflict, and returns status.
        Returns: status ("PROCESSED" or "DUPLICATE")
        """
        last_time = self.seen_keys.get(key)
        existing_hash = self.payload_hashes.get(key)

        is_tampered, incoming_hash = detect_replay_conflict(existing_hash, payload or {})
        status = check_deduplication_window(timestamp, last_time, self.window_seconds)

        if status == "PROCESSED":
            self.seen_keys[key] = float(timestamp)
            self.payload_hashes[key] = incoming_hash

        return transition_state("INIT", status)

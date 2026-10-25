"""
Replay Conflict Guard Module
Detects whether repeated idempotency keys present identical payloads or payload tampering attacks.
"""
from payload_hasher import compute_payload_hash

def detect_replay_conflict(existing_hash, incoming_payload):
    """
    Checks if an incoming message payload matches the recorded hash for that key.
    Returns: (is_tampered, incoming_hash)
    """
    incoming_hash = compute_payload_hash(incoming_payload)
    if existing_hash is None:
        return False, incoming_hash
    is_tampered = (existing_hash != incoming_hash)
    return is_tampered, incoming_hash

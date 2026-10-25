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
    # TODO (Learner):
    # 1. Compute incoming_hash using compute_payload_hash(incoming_payload).
    # 2. If existing_hash is None: return False, incoming_hash.
    # 3. If existing_hash != incoming_hash: return True, incoming_hash (payload tampering detected!).
    # 4. Otherwise return False, incoming_hash.
    return False, ""

"""
Payload Cryptographic Hasher Module
Generates deterministic canonical SHA-256 hashes of message payloads.
"""
import hashlib
import json

def compute_payload_hash(payload):
    """
    Computes deterministic SHA-256 hash of payload by sorting keys.
    Returns: 64-character hex string
    """
    if not isinstance(payload, dict):
        return hashlib.sha256(b"").hexdigest()

    try:
        serialized = json.dumps(payload, sort_keys=True, separators=(',', ':'))
        return hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    except Exception:
        return hashlib.sha256(str(payload).encode("utf-8")).hexdigest()

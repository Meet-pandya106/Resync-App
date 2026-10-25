"""
Message Ingress Schema Validator Module
Validates message formatting, timestamp finiteness, and idempotency key constraints.
"""
import math

def validate_message(msg):
    """
    Validates a single streaming message:
    { "idempotency_key": str, "timestamp": float, "payload": dict (optional) }
    
    Returns: (is_valid, sanitized_msg)
    """
    if not isinstance(msg, dict):
        return False, None

    key = msg.get("idempotency_key")
    if not isinstance(key, str) or not key.strip():
        return False, None

    ts = msg.get("timestamp")
    if ts is None or isinstance(ts, bool) or not isinstance(ts, (int, float)):
        return False, None
    if math.isnan(ts) or math.isinf(ts) or ts < 0:
        return False, None

    payload = msg.get("payload", {})
    if payload is not None and not isinstance(payload, dict):
        return False, None

    return True, {
        "idempotency_key": str(key).strip(),
        "timestamp": float(ts),
        "payload": payload if isinstance(payload, dict) else {},
    }

"""
Request Ingress Validator Module
Validates incoming rate limiter request records against strict typing and bounds.
"""
import math

def validate_request(req):
    """
    Validates a single rate limit request record:
    { "client_id": str, "timestamp": float, "cost": int }
    
    Guards:
    - Must be a dictionary.
    - 'client_id' must be a non-empty string.
    - 'timestamp' must be a finite, non-negative numeric timestamp.
    - 'cost' must be a strictly positive integer or float (> 0).
    
    Returns: (is_valid, sanitized_req or None)
    """
    if not isinstance(req, dict):
        return False, None

    client_id = req.get("client_id")
    if not isinstance(client_id, str) or not client_id.strip():
        return False, None

    ts = req.get("timestamp")
    if ts is None or isinstance(ts, bool) or not isinstance(ts, (int, float)):
        return False, None
    if math.isnan(ts) or math.isinf(ts) or ts < 0:
        return False, None

    cost = req.get("cost")
    if cost is None or isinstance(cost, bool) or not isinstance(cost, (int, float)):
        return False, None
    if math.isnan(cost) or math.isinf(cost) or cost <= 0:
        return False, None

    return True, {
        "client_id": str(client_id).strip(),
        "timestamp": float(ts),
        "cost": float(cost),
    }

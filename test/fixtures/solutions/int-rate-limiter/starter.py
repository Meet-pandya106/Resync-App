"""
Token Bucket Rate Limiter Entry Point
Dispatches request stream across isolated client buckets with ingress validation and telemetry.
"""
from request_validator import validate_request
from client_registry import ClientBucketRegistry
from telemetry_tracker import TelemetryTracker

def evaluate_token_bucket(requests, capacity, refill_rate_per_sec):
    """
    Evaluates requests against a multi-client token bucket rate limiter.
    Returns: list of booleans (True for allowed, False for denied).
    """
    if not isinstance(requests, list) or capacity <= 0 or refill_rate_per_sec <= 0:
        return []

    registry = ClientBucketRegistry(capacity, refill_rate_per_sec)
    telemetry = TelemetryTracker()
    results = []

    for req in requests:
        is_valid, sanitized = validate_request(req)
        if not is_valid:
            telemetry.record_decision(False, 0)
            results.append(False)
            continue

        allowed = registry.process_request(
            sanitized["client_id"],
            sanitized["timestamp"],
            sanitized["cost"]
        )
        telemetry.record_decision(allowed, sanitized["cost"] if allowed else 0)
        results.append(allowed)

    return results

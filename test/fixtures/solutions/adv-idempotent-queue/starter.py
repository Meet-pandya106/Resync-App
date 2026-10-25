"""
Idempotent Stream Processing Entry Point
Coordinates stream ingestion, schema validation, deduplication, and journal logging.
"""
from message_schema import validate_message
from ledger_store import IdempotencyLedger
from audit_journal import AuditJournal

def process_idempotent_stream(messages, deduplication_window_seconds):
    """
    Processes a message stream enforcing idempotent execution within a sliding window.
    Returns: list of dicts [{"idempotency_key", "status", "timestamp"}]
    """
    if not isinstance(messages, list) or deduplication_window_seconds <= 0:
        return []

    ledger = IdempotencyLedger(deduplication_window_seconds)
    journal = AuditJournal()
    results = []

    for raw_msg in messages:
        is_valid, msg = validate_message(raw_msg)
        if not is_valid:
            continue

        key = msg["idempotency_key"]
        ts = msg["timestamp"]
        payload = msg.get("payload", {})

        status = ledger.ingest(key, ts, payload)
        journal.record_event(key, status, ts)

        results.append({
            "idempotency_key": key,
            "status": status,
            "timestamp": ts
        })

    return results

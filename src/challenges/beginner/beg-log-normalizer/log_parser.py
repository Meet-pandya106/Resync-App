"""
Log Line Parser Module
Decodes raw log inputs into structured tokens supporting JSON and plaintext formats.
"""
import json
import re

def parse_raw_log(raw_log):
    """
    Parses a raw log string into (level, timestamp, message).
    Returns (level, timestamp, message) or (None, None, None) on malformed format.
    """
    if not isinstance(raw_log, str) or not raw_log.strip():
        return None, None, None

    cleaned = raw_log.strip()

    # JSON formatted log line
    if cleaned.startswith("{"):
        try:
            data = json.loads(cleaned)
            level = data.get("level")
            ts = data.get("timestamp")
            msg = data.get("msg") if "msg" in data else data.get("message")
            if not level or not ts or msg is None:
                return None, None, None
            return str(level).upper(), str(ts), str(msg)
        except Exception:
            return None, None, None

    # Plain text format: [LEVEL] TIMESTAMP - message
    match = re.match(r"^\[([a-zA-Z]+)\]\s+([\d\-T:]+)\s*-\s*(.*)$", cleaned)
    if not match:
        return None, None, None

    level_raw, ts, msg = match.groups()
    return level_raw.upper(), ts, msg

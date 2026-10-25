"""
Log Normalizer Main Entry Point
Orchestrates raw line parsing, level normalization, and payload sanitization.
"""
from log_parser import parse_raw_log
from sanitizer import clean_message

def normalize_log_record(raw_log):
    """
    Parses a raw log string and returns a normalized dictionary:
      {
        "level": str (uppercase),
        "timestamp": str (ISO format),
        "message": str (sanitized)
      }
    Returns None if malformed, missing fields, or empty.
    """
    level, ts, msg = parse_raw_log(raw_log)
    if not level or not ts or msg is None:
        return None

    return {
        "level": level,
        "timestamp": ts,
        "message": clean_message(msg)
    }

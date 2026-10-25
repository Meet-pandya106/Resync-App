"""
Stream Sanitizer Module
Validates hex stream input and converts to raw byte array.
"""

def sanitize_hex_stream(raw_hex_stream):
    """
    Validates string format and decodes hex string to bytes.
    Minimum valid packet is 11 bytes (22 hex characters).
    Returns (is_valid, bytes or None)
    """
    if not isinstance(raw_hex_stream, str) or len(raw_hex_stream) < 22:
        return False, None
    try:
        raw_bytes = bytes.fromhex(raw_hex_stream)
        return True, raw_bytes
    except ValueError:
        return False, None

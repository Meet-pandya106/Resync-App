"""
Framing Verifier Module
Verifies total frame size against declared length.
"""
from magic_guard import verify_magic_bytes

def verify_frame_bounds(byte_data, declared_len):
    """
    Total frame must equal 4 (magic) + 2 (len) + 1 (type) + declared_len + 4 (crc).
    Returns: bool
    """
    if not verify_magic_bytes(byte_data):
        return False
    expected_total = 7 + declared_len + 4
    return len(byte_data) == expected_total

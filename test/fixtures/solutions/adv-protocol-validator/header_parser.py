"""
Header Parser Module
Parses payload length and packet type with boundary enforcement.
"""
MAX_PAYLOAD_LEN = 1024

def parse_header_fields(byte_data):
    """
    Parses length (uint16 big-endian) and packet type (uint8).
    Enforces MAX_PAYLOAD_LEN <= 1024.
    Returns: (is_valid, length, packet_type)
    """
    if not isinstance(byte_data, (bytes, bytearray)) or len(byte_data) < 7:
        return False, 0, 0

    declared_len = int.from_bytes(byte_data[4:6], byteorder="big")
    if declared_len > MAX_PAYLOAD_LEN:
        return False, 0, 0

    packet_type = byte_data[6]
    return True, declared_len, packet_type

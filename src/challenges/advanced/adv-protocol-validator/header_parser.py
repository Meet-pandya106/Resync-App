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
    # TODO (Learner):
    # 1. Check byte_data is bytes or bytearray with len >= 7.
    # 2. Extract declared length: uint16 big-endian at byte_data[4:6].
    # 3. Guard declared length: 0 <= declared_len <= MAX_PAYLOAD_LEN.
    # 4. Extract packet_type uint8 at byte_data[6].
    # 5. Return (True, declared_len, packet_type) if valid, else (False, 0, 0).
    return False, 0, 0

"""
Payload Extractor Module
Extracts sliced payload bytes and trailing CRC32 checksum field.
"""

def extract_payload_and_crc(byte_data, declared_len):
    """
    Slices payload and reads 4-byte CRC (uint32 big-endian).
    Returns: (payload_bytes, expected_crc)
    """
    payload_end = 7 + declared_len
    payload = byte_data[7:payload_end]
    expected_crc = int.from_bytes(byte_data[payload_end : payload_end + 4], byteorder="big")
    return payload, expected_crc

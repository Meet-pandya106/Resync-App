"""
Magic Byte Guard Module
Enforces packet framing magic signature (0xDEADBEEF).
"""
MAGIC_SIGNATURE = b'\xde\xad\xbe\xef'

def verify_magic_bytes(byte_data):
    """
    Checks if first 4 bytes match the protocol magic signature.
    Returns: bool
    """
    if not isinstance(byte_data, (bytes, bytearray)) or len(byte_data) < 4:
        return False
    return byte_data[:4].lower() == MAGIC_SIGNATURE

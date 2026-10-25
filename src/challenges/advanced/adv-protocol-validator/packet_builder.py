"""
Packet Builder Module
Constructs standardized packet output dictionary.
"""
from protocol_telemetry import ProtocolTelemetry

def build_decoded_packet(packet_type, length, payload_bytes, telemetry=None):
    """
    Constructs output dictionary {"type": int, "length": int, "payload_hex": str}.
    """
    payload_hex = payload_bytes.hex().upper()
    if telemetry:
        telemetry.record_success(packet_type, length)
    return {
        "type": packet_type,
        "length": length,
        "payload_hex": payload_hex
    }

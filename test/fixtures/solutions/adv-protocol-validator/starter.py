"""
Framed Network Packet Decoder Entry Point
Decodes binary frame streams, validating magic headers, length bounds, and CRC32 signatures.
"""
from stream_sanitizer import sanitize_hex_stream
from magic_guard import verify_magic_bytes
from header_parser import parse_header_fields
from framing_verifier import verify_frame_bounds
from payload_extractor import extract_payload_and_crc
from crc_verifier import verify_crc32
from packet_builder import build_decoded_packet
from protocol_telemetry import ProtocolTelemetry

telemetry = ProtocolTelemetry()

def decode_frame_packet(raw_hex_stream):
    """
    Decodes binary network frame and validates CRC32 integrity.
    Returns: (True, dict) or (False, None)
    """
    valid_stream, byte_data = sanitize_hex_stream(raw_hex_stream)
    if not valid_stream:
        telemetry.record_failure("invalid_stream")
        return False, None

    if not verify_magic_bytes(byte_data):
        telemetry.record_failure("magic_mismatch")
        return False, None

    valid_header, declared_len, packet_type = parse_header_fields(byte_data)
    if not valid_header:
        telemetry.record_failure("invalid_header")
        return False, None

    if not verify_frame_bounds(byte_data, declared_len):
        telemetry.record_failure("bounds_mismatch")
        return False, None

    payload, expected_crc = extract_payload_and_crc(byte_data, declared_len)

    if not verify_crc32(payload, expected_crc):
        telemetry.record_failure("crc_mismatch")
        return False, None

    packet = build_decoded_packet(packet_type, declared_len, payload, telemetry)
    return True, packet

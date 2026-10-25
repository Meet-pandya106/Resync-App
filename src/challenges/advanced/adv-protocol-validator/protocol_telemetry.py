"""
Protocol Telemetry Module
Tracks decoding operational statistics and rejection reasons.
"""

class ProtocolTelemetry:
    def __init__(self):
        self.valid_frames = 0
        self.corrupted_frames = 0
        self.crc_mismatches = 0

    def record_success(self, packet_type, length):
        self.valid_frames += 1

    def record_failure(self, reason):
        self.corrupted_frames += 1
        if reason == "crc_mismatch":
            self.crc_mismatches += 1

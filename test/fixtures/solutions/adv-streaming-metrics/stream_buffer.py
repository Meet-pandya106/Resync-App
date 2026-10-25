"""
Stream Buffer Module
Flattens nested chunks and normalizes numerical values.
"""
from chunk_validator import validate_stream_inputs

class StreamBuffer:
    def __init__(self):
        self.buffer = []

    def ingest_chunk(self, chunk):
        if isinstance(chunk, (list, tuple)):
            for val in chunk:
                if isinstance(val, (int, float)) and not isinstance(val, bool):
                    self.buffer.append(float(val))

    def ingest_all(self, chunks):
        for c in chunks:
            self.ingest_chunk(c)
        return list(self.buffer)

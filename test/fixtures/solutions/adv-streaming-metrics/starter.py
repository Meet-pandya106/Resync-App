"""
Streaming Quantile Estimator Entry Point
Aggregates chunked metric telemetry and produces percentile latency distributions.
"""
from chunk_validator import validate_stream_inputs
from stream_buffer import StreamBuffer
from sorting_pipeline import SortedSamplePipeline
from quantile_sketcher import QuantileSketcher
from sample_telemetry import SampleTelemetry
from result_formatter import format_quantiles
from audit_journal import AuditJournal

def compute_streaming_quantiles(stream_chunks, target_quantiles):
    """
    Computes exact/nearest-rank quantiles across aggregated streaming chunks.
    Returns: dict {str(q): float}
    """
    valid, chunks, quantiles = validate_stream_inputs(stream_chunks, target_quantiles)
    if not valid:
        return {}

    buffer = StreamBuffer()
    raw_samples = buffer.ingest_all(chunks)
    if not raw_samples:
        return {}

    pipeline = SortedSamplePipeline(raw_samples)
    sketcher = QuantileSketcher(pipeline)
    telemetry = SampleTelemetry(raw_samples)
    journal = AuditJournal()

    estimates = {}
    for q in quantiles:
        val = sketcher.estimate_quantile(q)
        if val is not None:
            estimates[q] = val

    return format_quantiles(estimates, journal)

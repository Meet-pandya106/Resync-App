"""
Event-Time Streaming Watermark Aggregator Entry Point
Coordinates event ingestion, late arrival filtering, and tumbling window finalization.
"""
from watermark_tracker import WatermarkTracker
from window_aggregator import TumblingWindowAggregator

def aggregate_windowed_events(event_stream, watermark_delay_sec, window_size_sec):
    """
    Aggregates metrics into event-time tumbling windows bounded by watermarks.
    Returns: dict {str(window_start): sum_metrics}
    """
    if not isinstance(event_stream, list) or window_size_sec <= 0:
        return {}

    tracker = WatermarkTracker(watermark_delay_sec)
    aggregator = TumblingWindowAggregator(window_size_sec)

    for event in event_stream:
        if not isinstance(event, dict) or "event_time" not in event or "metric" not in event:
            continue

        e_time = event["event_time"]
        metric = event["metric"]

        # Check lateness against current watermark before updating high watermark
        is_late = tracker.is_late(e_time)

        # Ingest into window aggregator
        aggregator.ingest(e_time, metric, is_late)

        # Progress high watermark if event is in-order
        tracker.observe(e_time)

    return aggregator.emit_finalized(tracker.current_watermark)

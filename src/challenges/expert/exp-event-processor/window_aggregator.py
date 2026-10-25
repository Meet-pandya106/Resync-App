"""
Tumbling Window Aggregator Module
Accumulates metrics across aligned event-time windows and materializes finalized buckets.
"""

class TumblingWindowAggregator:
    """
    Maintains fixed tumbling windows aligned to multiples of window_size_sec.
    """
    def __init__(self, window_size_sec):
        self.window_size_sec = window_size_sec
        # windows: {window_start_int: aggregated_metric_sum}
        self.windows = {}

    def ingest(self, event_time, metric, is_late):
        """
        Calculates window boundary and applies metric if not flagged as late.
        Window is registered even if late to record presence.
        """
        w_start = (int(event_time) // self.window_size_sec) * self.window_size_sec
        if w_start not in self.windows:
            self.windows[w_start] = 0

        if not is_late:
            self.windows[w_start] += metric

    def emit_finalized(self, watermark):
        """
        Materializes all windows whose window_end <= watermark.
        Returns: dict mapping str(window_start) -> metric_sum.
        """
        if watermark is None:
            return {}

        finalized = {}
        for w_start, metric_sum in self.windows.items():
            w_end = w_start + self.window_size_sec
            if w_end <= watermark:
                finalized[str(w_start)] = metric_sum

        return finalized

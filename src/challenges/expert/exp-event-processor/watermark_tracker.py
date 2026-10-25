"""
Streaming Watermark Tracker Module
Maintains high-watermark progression and detects out-of-order late events beyond the allowed delay.
"""

class WatermarkTracker:
    """
    Tracks streaming event-time progression and computes heuristic watermark horizons.
    Watermark = max(event_time_seen) - watermark_delay.
    """
    def __init__(self, delay_sec):
        self.delay_sec = delay_sec
        self.max_event_time = None

    def observe(self, event_time):
        """
        Updates the maximum observed event-time timestamp.
        """
        if self.max_event_time is None or event_time > self.max_event_time:
            self.max_event_time = event_time

    @property
    def current_watermark(self):
        """
        Returns current watermark threshold or None if no events observed.
        """
        if self.max_event_time is None:
            return None
        return self.max_event_time - self.delay_sec

    def is_late(self, event_time):
        """
        Flags event as late if its event-time falls strictly behind current watermark.
        """
        wm = self.current_watermark
        if wm is None:
            return False
        return event_time < wm

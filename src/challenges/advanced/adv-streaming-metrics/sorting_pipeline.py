"""
Sorting Pipeline Module
Sorts raw stream buffers and provides indexed ordered access.
"""

class SortedSamplePipeline:
    def __init__(self, raw_samples):
        self.sorted_samples = sorted(raw_samples)
        self.size = len(self.sorted_samples)

    def is_empty(self):
        return self.size == 0

    def get_at(self, index):
        if 0 <= index < self.size:
            return self.sorted_samples[index]
        return None

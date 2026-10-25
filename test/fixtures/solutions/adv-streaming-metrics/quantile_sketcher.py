"""
Quantile Sketcher Module
Estimates nearest-rank quantiles from sorted sample pipelines.
"""
from rank_calculator import calculate_nearest_rank_index

class QuantileSketcher:
    def __init__(self, sorted_pipeline):
        self.pipeline = sorted_pipeline

    def estimate_quantile(self, q):
        if self.pipeline.is_empty():
            return None
        idx = calculate_nearest_rank_index(q, self.pipeline.size)
        return self.pipeline.get_at(idx)

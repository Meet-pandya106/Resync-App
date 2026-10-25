"""
Rank Calculator Module
Calculates nearest-rank index with boundary clamping.
"""
import math

def calculate_nearest_rank_index(q, total_count):
    if total_count <= 0:
        return 0
    q_float = float(q)
    if q_float <= 0.0:
        return 0
    idx = math.ceil(q_float * total_count) - 1
    return max(0, min(total_count - 1, idx))

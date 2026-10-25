"""
Rolling Window Statistics Module
Computes population mean and standard deviation for streaming numeric slices.
"""
import math

def compute_window_stats(window):
    """
    Computes mean and population standard deviation over a list of numeric points.
    Returns: (mean, std_dev)
    """
    # TODO (Learner):
    # 1. If window is empty, return (0.0, 0.0).
    # 2. Compute arithmetic mean: sum(window) / len(window).
    # 3. Compute population variance: sum((x - mean) ** 2) / len(window).
    # 4. Return (mean, math.sqrt(variance)).
    return 0.0, 0.0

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
    if not window:
        return 0.0, 0.0
    n = len(window)
    mean = sum(window) / n
    variance = sum((x - mean) ** 2 for x in window) / n
    std_dev = math.sqrt(variance)
    return mean, std_dev

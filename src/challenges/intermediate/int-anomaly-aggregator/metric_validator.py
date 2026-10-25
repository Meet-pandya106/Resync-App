"""
Metric Ingress Validator Module
Validates streaming telemetry sequences and threshold parameters against NaN and infinite bounds.
"""
import math

def validate_metric_inputs(metric_series, window_size, z_threshold):
    """
    Validates input parameters for anomaly detection:
    - metric_series must be a list of non-empty numbers
    - window_size must be integer >= 2
    - z_threshold must be numeric > 0
    
    Returns: (is_valid, cleaned_series)
    """
    if not isinstance(metric_series, list):
        return False, []
    if not isinstance(window_size, int) or isinstance(window_size, bool) or window_size < 2:
        return False, []
    if not isinstance(z_threshold, (int, float)) or isinstance(z_threshold, bool) or z_threshold <= 0:
        return False, []
    if len(metric_series) < window_size:
        return False, []

    cleaned = []
    for x in metric_series:
        if x is None or isinstance(x, bool) or not isinstance(x, (int, float)):
            return False, []
        if math.isnan(x) or math.isinf(x):
            return False, []
        cleaned.append(float(x))

    return True, cleaned

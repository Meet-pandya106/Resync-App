"""
Streaming Anomaly Detector Entry Point
Coordinates rolling window statistical tracking and Z-score outlier classification.
"""
from metric_validator import validate_metric_inputs
from window_buffer import extract_prior_window
from window_stats import compute_window_stats
from zscore_filter import evaluate_zscore

def detect_metric_anomalies(metric_series, window_size, z_threshold):
    """
    Detects statistical anomalies using rolling Z-score over streaming metrics.
    Returns: list of dicts [{"index", "value", "is_anomaly", "z_score"}]
    """
    if not isinstance(metric_series, list) or window_size <= 0 or z_threshold <= 0:
        return []

    # TODO (Learner):
    # Iterate through metric_series by index i and val:
    # 1. Extract prior sliding window of up to window_size points via extract_prior_window(metric_series, i, window_size).
    # 2. If window has fewer than 2 elements, record anomaly=False, z_score=0.0.
    # 3. Otherwise compute mean, std_dev via compute_window_stats(window) and evaluate via evaluate_zscore(val, mean, std_dev, z_threshold).
    # 4. Append {"index": i, "value": val, "is_anomaly": is_anomaly, "z_score": round(z, 2)} to results.
    return []

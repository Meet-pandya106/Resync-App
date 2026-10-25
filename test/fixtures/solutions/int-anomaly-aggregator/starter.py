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
    Returns: list of dicts [{"index", "value", "z_score", "expected_mean"}]
    """
    is_valid, series = validate_metric_inputs(metric_series, window_size, z_threshold)
    if not is_valid:
        return []

    anomalies = []

    for i in range(window_size, len(series)):
        val = series[i]
        window = extract_prior_window(series, i, window_size)
        mean, std_dev = compute_window_stats(window)
        is_anomaly, z = evaluate_zscore(val, mean, std_dev, z_threshold)

        if is_anomaly:
            anomalies.append({
                "index": i,
                "value": val,
                "z_score": round(z, 2),
                "expected_mean": round(mean, 2)
            })

    return anomalies

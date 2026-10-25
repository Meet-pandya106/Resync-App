"""
Z-Score Outlier Filter Module
Calculates standard score and detects statistical outliers while guarding division by zero.
"""

def evaluate_zscore(val, mean, std_dev, threshold):
    """
    Computes absolute Z-score and checks if it reaches or exceeds threshold.
    Returns: (is_anomaly, z_score).
    Guards std_dev < 1e-9 (zero variance) by returning (False, 0.0).
    """
    # TODO (Learner):
    # 1. Guard against division by zero: if std_dev < 1e-9, return (False, 0.0).
    # 2. Compute absolute z-score: abs(val - mean) / std_dev.
    # 3. Return (z >= threshold, z).
    return False, 0.0

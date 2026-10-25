"""
Retry Policy Decision Engine Module
Determines whether an attempt can be retried and computes accumulated backoff delays.
"""
from error_classifier import classify_attempt
from backoff_calculator import compute_attempt_delay

class RetryPolicy:
    """
    Evaluates retry eligibility and backoff schedule across sequential job attempts.
    """
    def __init__(self, max_attempts, backoff_base_sec):
        self.max_attempts = int(max_attempts)
        self.backoff_base_sec = float(backoff_base_sec)

    def evaluate_step(self, status_code, current_attempt, has_more_attempts):
        """
        Evaluates a single attempt step:
        - Returns: (action, is_terminal, delay_to_add)
          action: "COMPLETED", "FAILED_PERMANENT", "RETRY", "FAILED_TRANSIENT"
        """
        category = classify_attempt(status_code)

        if category == "SUCCESS":
            return "COMPLETED", True, 0.0

        if category == "PERMANENT" or category == "UNKNOWN":
            return "FAILED_PERMANENT", True, 0.0

        # Transient error
        if current_attempt < self.max_attempts and has_more_attempts:
            delay = compute_attempt_delay(current_attempt, self.backoff_base_sec)
            return "RETRY", False, delay
        else:
            return "FAILED_TRANSIENT", True, 0.0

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
        # TODO (Learner):
        # 1. Classify status_code via classify_attempt(status_code).
        # 2. If "SUCCESS": return "COMPLETED", True, 0.0.
        # 3. If "PERMANENT" or "UNKNOWN": return "FAILED_PERMANENT", True, 0.0.
        # 4. If transient and current_attempt < self.max_attempts and has_more_attempts:
        #    Compute delay via compute_attempt_delay(current_attempt, self.backoff_base_sec).
        #    Return "RETRY", False, delay.
        # 5. Otherwise return "FAILED_TRANSIENT", True, 0.0.
        return "FAILED_PERMANENT", True, 0.0

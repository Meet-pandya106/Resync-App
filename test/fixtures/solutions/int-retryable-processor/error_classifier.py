"""
Error Classification Subsystem
Distinguishes transient/recoverable network faults from unrecoverable client errors.
"""

TRANSIENT_ERRORS = {"503_UNAVAILABLE", "TIMEOUT"}
PERMANENT_ERRORS = {"400_BAD_REQUEST", "401_UNAUTHORIZED"}

def classify_attempt(status_code):
    """
    Classifies a job execution status into CATEGORY:
    - "SUCCESS"
    - "TRANSIENT" (eligible for retry)
    - "PERMANENT" (aborts immediately)
    - "UNKNOWN"
    """
    if status_code == "SUCCESS":
        return "SUCCESS"
    if status_code in TRANSIENT_ERRORS:
        return "TRANSIENT"
    if status_code in PERMANENT_ERRORS:
        return "PERMANENT"
    return "UNKNOWN"

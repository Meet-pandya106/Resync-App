"""
Job Task Ingress Validator Module
Validates incoming job specifications and execution parameter bounds.
"""

def validate_job_batch(job_stream, max_attempts, backoff_base_sec):
    """
    Validates global execution parameters:
    - job_stream must be a list
    - max_attempts must be an integer > 0
    - backoff_base_sec must be a numeric value >= 0
    
    Returns: bool
    """
    if not isinstance(job_stream, list):
        return False
    if not isinstance(max_attempts, int) or isinstance(max_attempts, bool) or max_attempts <= 0:
        return False
    if not isinstance(backoff_base_sec, (int, float)) or isinstance(backoff_base_sec, bool) or backoff_base_sec < 0:
        return False
    return True

def validate_job_record(job):
    """
    Validates an individual job specification record:
    { "job_id": str, "attempts": list of str }
    
    Returns: (is_valid, sanitized_job)
    """
    if not isinstance(job, dict):
        return False, None

    job_id = job.get("job_id")
    if not isinstance(job_id, str) or not job_id.strip():
        return False, None

    attempts = job.get("attempts")
    if not isinstance(attempts, (list, tuple)):
        return False, None

    clean_attempts = [str(a).strip().upper() for a in attempts if a is not None]
    return True, {
        "job_id": str(job_id).strip(),
        "attempts": clean_attempts,
    }

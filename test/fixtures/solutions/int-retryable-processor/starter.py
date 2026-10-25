"""
Resilient Job Retry Executor Entry Point
Coordinates job attempt loops, error classification, and backoff delay aggregation.
"""
from task_validator import validate_job_batch, validate_job_record
from retry_policy import RetryPolicy

def execute_with_retry(job_stream, max_attempts, backoff_base_sec):
    """
    Simulates resilient job execution with exponential backoff and error classification.
    Returns: dict mapping job_id -> {"status", "attempts_used", "total_delay_sec"}
    """
    if not validate_job_batch(job_stream, max_attempts, backoff_base_sec):
        return {}

    policy = RetryPolicy(max_attempts, backoff_base_sec)
    results = {}

    for raw_job in job_stream:
        is_valid, job = validate_job_record(raw_job)
        if not is_valid:
            continue

        job_id = job["job_id"]
        attempts = job["attempts"]
        attempts_used = 0
        total_delay = 0.0
        final_status = "FAILED_TRANSIENT"

        for idx, status_code in enumerate(attempts):
            if attempts_used >= max_attempts:
                break

            attempts_used += 1
            has_more = (attempts_used < max_attempts) and (idx + 1 < len(attempts))
            action, is_terminal, delay = policy.evaluate_step(status_code, attempts_used, has_more)

            total_delay += delay
            final_status = action

            if is_terminal:
                break

        results[job_id] = {
            "status": final_status if final_status != "RETRY" else "FAILED_TRANSIENT",
            "attempts_used": attempts_used,
            "total_delay_sec": round(total_delay, 4)
        }

    return results

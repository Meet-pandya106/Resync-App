"""
Task Retry & Dead-Letter Router Module
Applies retry threshold invariants to route tasks to completed or dead-letter queues.
"""

def route_task(task, max_retries):
    """
    Evaluates whether a task succeeds or exceeds maximum allowed failures.
    Returns: "completed" if task['fails'] <= max_retries, else "dead_letter".
    """
    fails = task.get("fails", 0) if isinstance(task, dict) else 0
    if fails <= max_retries:
        return "completed"
    return "dead_letter"

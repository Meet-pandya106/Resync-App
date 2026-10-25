"""
Priority Sorter Module
Orders tasks by priority level (HIGH, MED, LOW) with stable FIFO tie-breaking.
"""

PRIORITY_WEIGHTS = {
    "HIGH": 0,
    "MED": 1,
    "LOW": 2
}

def sort_by_priority(tasks):
    """
    Sorts a task list by priority (HIGH first, then MED, then LOW).
    Preserves original insertion order for tasks with identical priorities.
    """
    if not isinstance(tasks, list):
        return []
        
    return sorted(
        tasks,
        key=lambda t: PRIORITY_WEIGHTS.get(t.get("priority", "LOW"), 3) if isinstance(t, dict) else 99
    )

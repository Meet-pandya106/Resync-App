"""
Distributed Saga Workflow Orchestrator Entry Point
Coordinates sequential multi-service steps and triggers LIFO rollback actions upon failure.
"""
from saga_step import execute_action
from compensation_manager import CompensationManager

def execute_saga_orchestrator(saga_definition, initial_state):
    """
    Coordinates distributed saga steps and triggers LIFO compensations on failure.
    Returns: {"status": "COMMITTED"|"COMPENSATED", "completed_steps": list, "compensated_steps": list, "state": dict}
    """
    if not isinstance(saga_definition, list) or not isinstance(initial_state, dict):
        return {
            "status": "COMPENSATED",
            "completed_steps": [],
            "compensated_steps": [],
            "state": {}
        }

    state = dict(initial_state)
    completed_steps = []
    comp_mgr = CompensationManager()

    for step in saga_definition:
        if not isinstance(step, dict):
            continue

        step_name = step.get("name", "anonymous_step")
        action = step.get("action")
        undo = step.get("undo")

        success = False
        try:
            success = execute_action(action, state)
        except Exception:
            success = False

        if success:
            completed_steps.append(step_name)
            comp_mgr.record_success(step_name, undo)
        else:
            # Trigger LIFO compensation rollback
            compensated_steps = comp_mgr.rollback(state, execute_action)
            return {
                "status": "COMPENSATED",
                "completed_steps": completed_steps,
                "compensated_steps": compensated_steps,
                "state": state
            }

    return {
        "status": "COMMITTED",
        "completed_steps": completed_steps,
        "compensated_steps": [],
        "state": state
    }

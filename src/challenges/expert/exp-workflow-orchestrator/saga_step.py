"""
Saga Step Action Execution Module
Simulates or dispatches forward actions and reverse compensations across domain states.
"""

def execute_action(action, state):
    """
    Executes a forward or compensating step action on the accumulator state.
    Returns: bool (True if step succeeded, False if step failed)
    """
    if callable(action):
        res = action(state)
        if isinstance(res, dict) and "ok" in res:
            return bool(res["ok"])
        return res is not False

    if not isinstance(action, str):
        return False

    act = action.upper()
    if act == "ADD_ITEM":
        state["stock"] = state.get("stock", 0) - 1
        return True
    elif act == "REMOVE_ITEM":
        state["stock"] = state.get("stock", 0) + 1
        return True
    elif act == "CHARGE":
        state["balance"] = state.get("balance", 0) - 25
        return True
    elif act == "REFUND":
        state["balance"] = state.get("balance", 0) + 25
        return True
    elif act in ("FAIL_PAYMENT", "FAIL_AUTH", "FAIL"):
        return False
    elif act in ("NOOP", "SUCCESS"):
        return True

    return True

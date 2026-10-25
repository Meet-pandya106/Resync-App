"""
Stock Invariant Checker Module
Guards against non-negative inventory balances, invalid operations, and non-positive quantities.
"""

def validate_operation(stock, op):
    """
    Validates an inventory operation against domain invariants.
    Returns (is_valid, op_type, item, qty).
    """
    if not isinstance(op, dict):
        return False, None, None, 0

    op_type = op.get("op")
    item = op.get("item")
    qty = op.get("qty")

    if not isinstance(qty, int) or qty <= 0:
        return False, op_type, item, 0

    if op_type == "ADD":
        return True, op_type, item, qty
    elif op_type == "REMOVE":
        curr = stock.get(item, 0)
        if curr < qty:
            return False, op_type, item, qty
        return True, op_type, item, qty

    return False, op_type, item, 0

"""
Delta Applier Module
Applies validated ADD and REMOVE mutations to an inventory state map.
"""

def apply_delta(stock, op_type, item, qty):
    """
    Mutates stock dictionary by applying positive or negative quantity delta.
    """
    if op_type == "ADD":
        stock[item] = stock.get(item, 0) + qty
    elif op_type == "REMOVE":
        stock[item] = stock.get(item, 0) - qty

"""
Account Balance Tracker Module
Applies atomic balance updates and guards against overdrafts with transaction rollback.
"""
from zero_sum_guard import verify_zero_sum

def apply_entries_with_rollback(entries, current_balances):
    """
    Applies double-entry mutations to account balances:
    - Debits increase balance.
    - Credits decrease balance.
    - If any account drops below 0, the entire transaction is rolled back.
    
    Returns: (is_valid, new_balances)
    """
    if not verify_zero_sum(entries):
        return False, current_balances

    tentative = dict(current_balances)

    for e in entries:
        acc = e["account"]
        debit = float(e.get("debit", 0.0))
        credit = float(e.get("credit", 0.0))

        curr = tentative.get(acc, 0.0)
        new_val = curr + debit - credit

        if new_val < -1e-6:
            # Overdraft violation: abort and rollback
            return False, current_balances

        tentative[acc] = round(new_val, 2)

    return True, tentative

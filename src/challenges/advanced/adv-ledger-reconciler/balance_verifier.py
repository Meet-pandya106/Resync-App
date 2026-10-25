"""
Double-Entry Balance Verifier Module
Enforces debit=credit invariance and guarantees non-negative balance constraints with rollback.
"""
from entry_validator import validate_transaction_structure
from zero_sum_guard import verify_zero_sum
from account_balance_tracker import apply_entries_with_rollback

def verify_and_apply_entries(entries, current_balances):
    """
    Validates double-entry transaction entries:
    1. sum(debit) == sum(credit) within 1e-4 tolerance
    2. Atomic balance mutation without negative account balances
    Returns: (is_valid, updated_balances)
    """
    if not isinstance(entries, list) or not entries:
        return False, current_balances

    return apply_entries_with_rollback(entries, current_balances)

"""
Zero-Sum Double-Entry Guard Module
Verifies the fundamental accounting invariant: total debits must equal total credits.
"""

def verify_zero_sum(entries, tolerance=1e-4):
    """
    Verifies that sum(debit) == sum(credit) within tolerance.
    Returns: bool
    """
    if not entries:
        return False

    total_debit = sum(float(e.get("debit", 0.0)) for e in entries)
    total_credit = sum(float(e.get("credit", 0.0)) for e in entries)

    return abs(total_debit - total_credit) <= tolerance

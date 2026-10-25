"""
Ledger Audit Reporter Module
Formats reconciliation summaries, balance sheets, and audit status records.
"""

def format_reconciliation_report(valid_count, rejected_count, balances, last_hash):
    """
    Constructs the canonical output dictionary for the double-entry reconciliation pipeline.
    """
    return {
        "valid_count": int(valid_count),
        "rejected_count": int(rejected_count),
        "final_balances": dict(balances),
        "last_hash": str(last_hash),
    }

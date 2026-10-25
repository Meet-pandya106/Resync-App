"""
Transaction Entry Validator Module
Validates transaction schema, accounts, and numeric amounts.
"""
import math

def validate_transaction_structure(tx):
    """
    Validates that a transaction is a dictionary containing 'tx_id' and a list of 'entries'.
    Returns: (is_valid, tx_id, entries, prev_hash)
    """
    if not isinstance(tx, dict):
        return False, "", [], ""

    tx_id = str(tx.get("tx_id", "")).strip()
    entries = tx.get("entries")
    if not tx_id or not isinstance(entries, (list, tuple)) or len(entries) == 0:
        return False, tx_id, [], ""

    prev_hash = str(tx.get("prev_hash", ""))

    clean_entries = []
    for e in entries:
        if not isinstance(e, dict):
            return False, tx_id, [], ""
        acc = str(e.get("account", "")).strip()
        if not acc:
            return False, tx_id, [], ""

        debit = e.get("debit", 0.0)
        credit = e.get("credit", 0.0)
        if isinstance(debit, bool) or not isinstance(debit, (int, float)) or math.isnan(debit) or debit < 0:
            return False, tx_id, [], ""
        if isinstance(credit, bool) or not isinstance(credit, (int, float)) or math.isnan(credit) or credit < 0:
            return False, tx_id, [], ""

        clean_entries.append({
            "account": acc,
            "debit": float(debit),
            "credit": float(credit),
        })

    return True, tx_id, clean_entries, prev_hash

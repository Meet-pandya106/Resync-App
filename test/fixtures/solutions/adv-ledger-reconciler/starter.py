"""
Double-Entry Ledger Reconciliation Entry Point
Coordinates transaction audit, atomic balance reconciliation, and cryptographic hash chains.
"""
from balance_verifier import verify_and_apply_entries
from crypto_hasher import compute_block_hash
from merkle_tree import compute_merkle_root
from audit_reporter import format_reconciliation_report

def reconcile_double_entry_ledger(transactions, initial_balances):
    """
    Validates double-entry transactions, guards non-negative balances, and maintains SHA-256 hash chain.
    Returns: {"valid_count": int, "rejected_count": int, "final_balances": dict, "last_hash": str}
    """
    if not isinstance(transactions, list) or not isinstance(initial_balances, dict):
        return {"valid_count": 0, "rejected_count": 0, "final_balances": {}, "last_hash": ""}

    balances = dict(initial_balances)
    valid_count = 0
    rejected_count = 0
    last_hash = ""
    confirmed_hashes = []

    for tx in transactions:
        if not isinstance(tx, dict):
            rejected_count += 1
            continue

        tx_id = str(tx.get("tx_id", "")).strip()
        entries = tx.get("entries", [])
        prev_hash = tx.get("prev_hash", last_hash)

        is_valid, new_balances = verify_and_apply_entries(entries, balances)
        if is_valid:
            valid_count += 1
            balances = new_balances
            last_hash = compute_block_hash(prev_hash, tx_id, entries)
            confirmed_hashes.append(last_hash)
        else:
            rejected_count += 1
            last_hash = prev_hash

    # Compute Merkle tree root over all confirmed block hashes
    merkle_root = compute_merkle_root(confirmed_hashes)

    return format_reconciliation_report(valid_count, rejected_count, balances, last_hash)

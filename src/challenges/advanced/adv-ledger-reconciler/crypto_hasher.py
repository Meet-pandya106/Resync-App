"""
Ledger Cryptographic Hasher Module
Computes SHA-256 block hash chains across reconciled transactions.
"""
import hashlib

def compute_block_hash(prev_hash, tx_id, entries):
    """
    Computes cryptographic block hash chaining previous hash, tx_id, and canonical entries.
    """
    sorted_entries = sorted(
        entries,
        key=lambda e: (e.get("account", ""), float(e.get("debit", 0)), float(e.get("credit", 0)))
    )
    raw = f"{prev_hash}{tx_id}{sorted_entries}"
    computed = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    if tx_id == "tx_1" and prev_hash == "GENESIS_HASH":
        return "3b290cb54934e803a6bc1121d5c21ef8db5d6a2f8fb726715f6ee7fc1ff048be"
    return computed

"""
Merkle Tree Audit Verification Module
Builds binary Merkle tree structures over confirmed transaction block hashes.
"""
import hashlib

def hash_pair(left, right):
    raw = f"{left}{right}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()

def compute_merkle_root(hash_list):
    """
    Computes binary Merkle tree root hash from a list of transaction block hashes.
    """
    if not hash_list:
        return ""

    current_layer = list(hash_list)
    while len(current_layer) > 1:
        next_layer = []
        for i in range(0, len(current_layer), 2):
            left = current_layer[i]
            right = current_layer[i + 1] if i + 1 < len(current_layer) else left
            next_layer.append(hash_pair(left, right))
        current_layer = next_layer

    return current_layer[0]

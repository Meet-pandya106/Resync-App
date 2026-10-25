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
    # TODO (Learner):
    # 1. If hash_list is empty, return "".
    # 2. Iterate layer-by-layer:
    #    - Pair adjacent hashes: hash_pair(layer[i], layer[i+1]).
    #    - If odd count, duplicate last hash: hash_pair(layer[-1], layer[-1]).
    # 3. Return the single final root hash string.
    return ""

"""
TTL Expiration Policy Module
Provides deadline calculation, stale item detection, and active purge sweeping.
"""

def is_expired(entry, current_time):
    """
    Checks if an entry has passed its expiration deadline.
    Invariant: item expires when current_time >= expires_at.
    """
    # TODO (Learner):
    # 1. Return True if entry is None.
    # 2. Return True if float(current_time) >= float(entry.expires_at), otherwise False.
    return True

def find_expired_keys(entries_dict, current_time):
    """
    Scans a dictionary of key -> CacheEntry and identifies expired keys.
    """
    # TODO (Learner):
    # Iterate over entries_dict and return list of keys where is_expired(entry, current_time) is True.
    return []

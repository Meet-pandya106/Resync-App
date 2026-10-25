"""
TTL Expiration Policy Module
Provides deadline calculation, stale item detection, and active purge sweeping.
"""

def is_expired(entry, current_time):
    """
    Checks if an entry has passed its expiration deadline.
    Invariant: item expires when current_time >= expires_at.
    """
    if entry is None:
        return True
    return float(current_time) >= float(entry.expires_at)

def find_expired_keys(entries_dict, current_time):
    """
    Scans a dictionary of key -> CacheEntry and identifies expired keys.
    Returns: list of expired key strings
    """
    expired = []
    for key, entry in list(entries_dict.items()):
        if is_expired(entry, current_time):
            expired.append(key)
    return expired

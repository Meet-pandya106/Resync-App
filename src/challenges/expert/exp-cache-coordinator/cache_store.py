"""
In-Memory Cache Store with TTL Expiration
Provides caching semantics for distributed key/value pairs.
"""

class CacheStore:
    def __init__(self):
        self._entries = {}

    def get(self, key, current_timestamp):
        """
        Retrieves a value if present and not expired (current_timestamp < expiry).
        Returns (hit: bool, val: any).
        """
        if key in self._entries:
            entry = self._entries[key]
            if current_timestamp < entry["expiry"]:
                return True, entry["val"]
        return False, None

    def set(self, key, val, expiry_timestamp):
        """Sets a cache entry with an explicit expiration timestamp."""
        self._entries[key] = {
            "val": val,
            "expiry": float(expiry_timestamp)
        }

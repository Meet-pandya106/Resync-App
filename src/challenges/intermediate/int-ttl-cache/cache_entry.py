"""
Cache Entry Record Module
Encapsulates individual cached item state, expiration time, and access sequence.
"""

class CacheEntry:
    """
    Represents an item stored in the TTL LRU cache.
    """
    def __init__(self, key, value, created_at, ttl_seconds):
        self.key = str(key)
        self.value = value
        self.created_at = float(created_at)
        self.ttl = float(ttl_seconds)
        self.expires_at = self.created_at + self.ttl
        self.last_accessed = self.created_at
        self.access_count = 1

    def touch(self, timestamp):
        """
        Updates the recency timestamp and increments access counter.
        """
        self.last_accessed = float(timestamp)
        self.access_count += 1

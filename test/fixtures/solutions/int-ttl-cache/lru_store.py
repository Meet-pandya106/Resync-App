"""
LRU Storage Engine Module
Maintains cache item recency, key mapping, and access ordering.
"""
from cache_entry import CacheEntry

class LRUStore:
    """
    Maintains active cache entries and recency metadata.
    """
    def __init__(self):
        self.entries = {}

    def __len__(self):
        return len(self.entries)

    def contains(self, key):
        return key in self.entries

    def get_entry(self, key):
        return self.entries.get(key)

    def put_entry(self, key, value, timestamp, ttl):
        entry = CacheEntry(key, value, timestamp, ttl)
        self.entries[key] = entry
        return entry

    def remove(self, key):
        if key in self.entries:
            del self.entries[key]
            return True
        return False

    def find_lru_key(self):
        """
        Identifies the least recently accessed key among all current entries.
        """
        if not self.entries:
            return None
        min_key = None
        min_ts = float("inf")
        for k, entry in self.entries.items():
            if entry.last_accessed < min_ts:
                min_ts = entry.last_accessed
                min_key = k
        return min_key

    def clear(self):
        self.entries.clear()

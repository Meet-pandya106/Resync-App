"""
Cache Eviction Manager Module
Coordinates active TTL purges and capacity-driven LRU evictions.
"""
from ttl_policy import find_expired_keys

class EvictionManager:
    """
    Enforces maximum capacity limits and TTL eviction ordering.
    """
    def __init__(self, lru_store, max_capacity):
        self.store = lru_store
        self.max_capacity = max(1, int(max_capacity))

    def purge_expired(self, current_time):
        """
        Actively evicts all entries whose expiration deadline has passed.
        Returns: count of purged entries
        """
        expired_keys = find_expired_keys(self.store.entries, current_time)
        for k in expired_keys:
            self.store.remove(k)
        return len(expired_keys)

    def ensure_capacity_for_insert(self, incoming_key, current_time):
        """
        Prepares the store for inserting a new entry:
        1. If key already exists, updates will not increase size.
        2. Purges any expired entries first.
        3. If still at max capacity, evicts the least recently used key.
        """
        if self.store.contains(incoming_key):
            return

        # Phase 1: Purge expired entries
        self.purge_expired(current_time)

        # Phase 2: If still at capacity, evict LRU entry
        while len(self.store) >= self.max_capacity:
            lru_k = self.store.find_lru_key()
            if lru_k is None:
                break
            self.store.remove(lru_k)

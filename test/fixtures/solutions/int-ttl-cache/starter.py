"""
TTL LRU Cache Simulator Entry Point
Executes sequence of cache operations and returns outputs for all retrieval queries.
"""
from lru_store import LRUStore
from eviction_manager import EvictionManager
from ttl_policy import is_expired

def simulate_ttl_cache(operations, max_capacity):
    """
    Simulates cache operations and returns outputs corresponding to GET operations.
    """
    if not isinstance(operations, list) or max_capacity <= 0:
        return []

    store = LRUStore()
    eviction = EvictionManager(store, max_capacity)
    get_results = []

    for op in operations:
        if not isinstance(op, (list, tuple)) or not op:
            continue

        cmd = str(op[0]).upper()

        if cmd == "SET" and len(op) >= 5:
            _, key, val, ttl, ts = op[:5]
            if float(ttl) <= 0:
                continue
            eviction.ensure_capacity_for_insert(key, ts)
            store.put_entry(key, val, ts, ttl)

        elif cmd == "GET" and len(op) >= 3:
            _, key, ts = op[:3]
            entry = store.get_entry(key)
            if entry is None:
                get_results.append(None)
            elif is_expired(entry, ts):
                store.remove(key)
                get_results.append(None)
            else:
                entry.touch(ts)
                get_results.append(entry.value)

        elif cmd == "PURGE" and len(op) >= 2:
            _, ts = op[:2]
            eviction.purge_expired(ts)

    return get_results

from cache_store import CacheStore
from flight_group import FlightGroup

def coordinate_cache_stampede(requests, simulated_data_store):
    """
    Coordinates high-concurrency read requests to prevent cache stampedes
    using single-flight deduplication and TTL caching.
    """
    if not isinstance(requests, list) or not isinstance(simulated_data_store, dict):
        return {"db_read_count": 0, "cache_hit_count": 0, "coalesced_count": 0, "results": {}}

    cache = CacheStore()
    flights = FlightGroup(window_seconds=0.5)

    db_read_count = 0
    cache_hit_count = 0
    coalesced_count = 0
    results = {}

    sorted_requests = sorted(requests, key=lambda r: (r.get("timestamp", 0), r.get("req_id", "")))

    for req in sorted_requests:
        req_id = req.get("req_id")
        key = req.get("key")
        ts = float(req.get("timestamp", 0))

        if not req_id or key is None:
            continue

        hit, val = cache.get(key, ts)
        if hit:
            cache_hit_count += 1
            results[req_id] = val
            continue

        coalesced, c_val = flights.get_active_flight(key, ts)
        if coalesced:
            coalesced_count += 1
            results[req_id] = c_val
            continue

        db_read_count += 1
        fetched = simulated_data_store.get(key)
        results[req_id] = fetched

        flights.record_flight(key, ts, fetched)
        cache.set(key, fetched, ts + 5.0)

    return {
        "db_read_count": db_read_count,
        "cache_hit_count": cache_hit_count,
        "coalesced_count": coalesced_count,
        "results": results
    }

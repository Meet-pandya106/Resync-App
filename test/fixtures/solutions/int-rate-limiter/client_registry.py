"""
Client State Registry Module
Maintains isolated token bucket state per client identifier.
"""
from token_bucket import consume_tokens

class ClientBucketRegistry:
    """
    Tracks state per client_id: (tokens, last_timestamp).
    Ensures state isolation and capacity boundaries between independent clients.
    """
    def __init__(self, capacity, refill_rate):
        self.capacity = float(capacity)
        self.refill_rate = float(refill_rate)
        self.clients = {}

    def has_client(self, client_id):
        return client_id in self.clients

    def get_client_state(self, client_id):
        return self.clients.get(client_id)

    def process_request(self, client_id, timestamp, cost):
        """
        Processes a single client request against their personal token bucket.
        New clients start with full capacity at their first request timestamp.
        """
        if client_id not in self.clients:
            # Client begins with full capacity
            self.clients[client_id] = (self.capacity, float(timestamp))

        current_tokens, last_time = self.clients[client_id]
        allowed, new_tokens, new_time = consume_tokens(
            current_tokens=current_tokens,
            last_timestamp=last_time,
            current_timestamp=timestamp,
            cost=cost,
            capacity=self.capacity,
            refill_rate=self.refill_rate
        )

        self.clients[client_id] = (new_tokens, new_time)
        return allowed

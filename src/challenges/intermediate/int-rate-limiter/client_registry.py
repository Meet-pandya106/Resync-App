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
        # TODO (Learner):
        # 1. If client_id is not yet in self.clients, initialize with (self.capacity, float(timestamp))
        # 2. Retrieve current_tokens and last_time for client_id
        # 3. Delegate to consume_tokens with current state and parameters
        # 4. Save updated (new_tokens, new_time) back to self.clients[client_id]
        # 5. Return the boolean allowed decision
        return False

"""
High-Availability Leader Election State Machine Entry Point
Simulates distributed consensus with term counters, leases, and split-brain fencing.
"""
from election_fsm import LeaderElectionFSM

def simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration):
    """
    Simulates lease-based leader election with term counters and fencing tokens.
    Returns: {"current_leader", "current_term", "accepted_mutations", "rejected_mutations"}
    """
    if not isinstance(cluster_nodes, list) or not isinstance(heartbeat_events, list):
        return {
            "current_leader": None,
            "current_term": 0,
            "accepted_mutations": [],
            "rejected_mutations": []
        }

    fsm = LeaderElectionFSM(lease_duration)
    accepted_mutations = []
    rejected_mutations = []

    for event in heartbeat_events:
        if not isinstance(event, list) or not event:
            continue

        cmd = event[0]
        if cmd == "HEARTBEAT" and len(event) >= 3:
            # ["HEARTBEAT", node_id, timestamp]
            node_id = event[1]
            ts = event[2]
            fsm.process_heartbeat(node_id, ts)
        elif cmd == "MUTATE" and len(event) >= 5:
            # ["MUTATE", node_id, fencing_token, value, timestamp]
            node_id = event[1]
            token = event[2]
            value = event[3]
            ts = event[4]
            accepted, val = fsm.process_mutation(node_id, token, value, ts)
            if accepted:
                accepted_mutations.append(val)
            else:
                rejected_mutations.append(val)

    return {
        "current_leader": fsm.current_leader,
        "current_term": fsm.current_term,
        "accepted_mutations": accepted_mutations,
        "rejected_mutations": rejected_mutations
    }

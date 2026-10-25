"""
Inverted Index Posting List Builder
Aggregates document term frequencies and compiles an alphabetically sorted inverted index.
"""
from collections import defaultdict
from term_frequency import compute_document_tf

def create_inverted_index(doc_tokens_map):
    """
    Constructs an inverted index from {doc_id: tokens_list}.
    Uses compute_document_tf to determine per-document frequencies.
    Returns: dict of {term: {doc_id: frequency}} sorted alphabetically by term.
    """
    postings = defaultdict(dict)

    for doc_id, tokens in doc_tokens_map.items():
        tf_map = compute_document_tf(tokens)
        for term, count in tf_map.items():
            postings[term][doc_id] = count

    # Return dictionary sorted alphabetically by term
    sorted_index = {}
    for term in sorted(postings.keys()):
        sorted_index[term] = dict(postings[term])

    return sorted_index

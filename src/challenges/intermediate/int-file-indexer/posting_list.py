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
    # TODO (Learner):
    # 1. For each doc_id and token list in doc_tokens_map, compute tf_map using compute_document_tf(tokens).
    # 2. Populate postings mapping term -> {doc_id: count}.
    # 3. Return a dict sorted alphabetically by term key: {term: {doc_id: count}}.
    return {}

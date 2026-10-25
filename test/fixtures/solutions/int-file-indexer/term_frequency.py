"""
Term Frequency Counter Module
Computes local term frequency distributions for a single document token stream.
"""
from collections import Counter

def compute_document_tf(tokens):
    """
    Computes term frequency counts for a token list.
    Returns: dict of {term: int_count}
    """
    if not tokens:
        return {}
    return dict(Counter(tokens))

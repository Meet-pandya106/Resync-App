"""
Inverted Search Index Builder Entry Point
Coordinates token extraction, stop-word elimination, and inverted index generation.
"""
from tokenizer import extract_raw_tokens
from stopword_filter import clean_stop_words, filter_tokens
from posting_list import create_inverted_index

def build_inverted_index(documents, stop_words):
    """
    Builds an inverted index from documents mapping term -> {doc_id: count}.
    Returns: dict sorted alphabetically by term.
    """
    if not isinstance(documents, dict):
        return {}

    stop_words_set = clean_stop_words(stop_words)
    doc_tokens_map = {}

    for doc_id, text in documents.items():
        if not isinstance(text, str):
            continue
        raw_tokens = extract_raw_tokens(text)
        filtered = filter_tokens(raw_tokens, stop_words_set, min_length=2)
        doc_tokens_map[str(doc_id)] = filtered

    return create_inverted_index(doc_tokens_map)

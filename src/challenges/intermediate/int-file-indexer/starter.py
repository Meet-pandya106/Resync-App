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

    # TODO (Learner):
    # 1. Clean stop_words using clean_stop_words(stop_words).
    # 2. For each doc_id and text in documents:
    #    - Extract raw tokens using extract_raw_tokens(text).
    #    - Filter tokens using filter_tokens(raw_tokens, stop_words_set, min_length=2).
    #    - Store in doc_tokens_map[str(doc_id)].
    # 3. Compile and return create_inverted_index(doc_tokens_map).
    return {}

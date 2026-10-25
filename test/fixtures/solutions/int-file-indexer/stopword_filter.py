"""
Stop-Word and Token Filter Module
Enforces minimum term length constraints, removes stop-words, and strips control characters.
"""

def clean_stop_words(stop_words):
    """
    Normalizes a list or set of stop words to lowercase strings.
    """
    if not stop_words:
        return set()
    return set(str(w).lower().strip() for w in stop_words if w is not None)

def filter_tokens(raw_tokens, stop_words_set, min_length=2):
    """
    Filters raw tokens:
    - Omit terms with length < min_length (default 2)
    - Omit terms present in stop_words_set
    """
    filtered = []
    for token in raw_tokens:
        t = str(token).lower().strip()
        if len(t) < min_length:
            continue
        if t in stop_words_set:
            continue
        filtered.append(t)
    return filtered

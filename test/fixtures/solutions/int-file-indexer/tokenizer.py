"""
Corpus Tokenizer Module
Extracts alphanumeric tokens from raw document text using normalized regex boundary patterns.
"""
import re

TOKEN_PATTERN = re.compile(r'\b[a-z0-9]+\b')

def extract_raw_tokens(text):
    """
    Extracts lowercase alphanumeric words from raw string text.
    Returns: list of strings
    """
    if not isinstance(text, str):
        return []
    return TOKEN_PATTERN.findall(text.lower())

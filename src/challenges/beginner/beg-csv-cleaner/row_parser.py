"""
CSV Row Parser Module
Extracts and normalizes comma-separated values with whitespace trimming.
"""

def parse_csv_line(line):
    """
    Splits a raw CSV string by comma and trims leading/trailing whitespace.
    Returns list of stripped tokens.
    """
    if not isinstance(line, str):
        return []
    return [token.strip() for token in line.split(",")]

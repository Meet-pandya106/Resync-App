"""
Window Buffer Slicing Module
Extracts strictly historical rolling sample windows without lookahead bias.
"""

def extract_prior_window(series, current_index, window_size):
    """
    Extracts the window of length window_size preceding current_index:
    series[current_index - window_size : current_index].
    Guarantees no lookahead data is included.
    """
    start = current_index - window_size
    if start < 0 or current_index > len(series):
        return []
    return series[start:current_index]

"""
Chunk Validator Module
Validates stream chunks and quantile query specifications.
"""

def validate_stream_inputs(stream_chunks, target_quantiles):
    if not isinstance(stream_chunks, (list, tuple)) or not target_quantiles:
        return False, [], []
    
    clean_quantiles = []
    for q in target_quantiles:
        try:
            q_val = float(q)
            if 0.0 <= q_val <= 1.0:
                clean_quantiles.append(q)
        except (ValueError, TypeError):
            continue
            
    return True, stream_chunks, clean_quantiles

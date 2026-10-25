"""
Result Formatter Module
Formats quantile outputs to 2 decimal places with string key mappings.
"""
from audit_journal import AuditJournal

def format_quantiles(raw_quantiles, journal=None):
    formatted = {}
    for q_key, val in raw_quantiles.items():
        if val is not None:
            r = round(float(val), 2)
            formatted[str(q_key)] = int(r) if r.is_integer() else r

    if journal:
        journal.log_snapshot(len(formatted), formatted)
    return formatted

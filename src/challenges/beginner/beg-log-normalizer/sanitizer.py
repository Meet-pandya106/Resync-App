"""
Log Stream Sanitizer Module
Responsible for stripping non-printable ASCII control characters (< 32)
from raw message streams to prevent log injection and terminal corruption.
"""

def clean_message(msg):
    """
    Strips dangerous control characters (ASCII < 32 except newline and tab)
    from log messages.
    """
    if not isinstance(msg, str):
        return ""
    return "".join(ch for ch in msg if ord(ch) >= 32 or ch in "\n\t")

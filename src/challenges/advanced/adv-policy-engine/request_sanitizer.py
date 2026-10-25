"""
Request Sanitizer Subsystem
Validates and extracts normalized request context attributes.
"""

def sanitize_request_context(context):
    if not isinstance(context, dict):
        return False, {}
    
    principal = str(context.get("principal", ""))
    action = str(context.get("action", ""))
    resource = str(context.get("resource", ""))
    
    cleaned = dict(context)
    cleaned["principal"] = principal
    cleaned["action"] = action
    cleaned["resource"] = resource
    return True, cleaned

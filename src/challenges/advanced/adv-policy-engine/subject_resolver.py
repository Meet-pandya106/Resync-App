"""
Subject Identity Resolver
Matches and resolves principal identity against policy specifications.
"""

def resolve_subject_match(policy_principal, request_principal):
    if policy_principal == "*" or policy_principal == request_principal:
        return True
    if policy_principal.endswith("*") and request_principal.startswith(policy_principal[:-1]):
        return True
    return False

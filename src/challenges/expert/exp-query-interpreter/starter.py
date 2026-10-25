"""
Safe AST Query Interpreter Entry Point
Executes structured filter queries over document collections without code injection risks.
"""
from query_ast import match_record_ast

def evaluate_safe_query(ast_query, dataset):
    """
    Evaluates AST filter queries over dataset without eval/exec execution risks.
    Returns: list of matching record dicts
    """
    if not isinstance(ast_query, dict) or not isinstance(dataset, list):
        return []

    return [record for record in dataset if isinstance(record, dict) and match_record_ast(record, ast_query)]

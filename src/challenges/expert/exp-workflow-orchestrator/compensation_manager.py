"""
Saga Compensation Manager Module
Maintains LIFO history stack of successfully completed steps and drives rollback upon fault.
"""

class CompensationManager:
    """
    Manages reverse undo sequence for distributed saga transactions.
    """
    def __init__(self):
        # stack of (step_name, undo_action)
        self.stack = []

    def record_success(self, step_name, undo_action):
        """
        Pushes completed step and its corresponding rollback handler to history stack.
        """
        self.stack.append((step_name, undo_action))

    def rollback(self, state, executor_func):
        """
        Pops and applies compensating actions in exact LIFO order.
        Returns: list of compensated step names.
        """
        compensated_names = []
        while self.stack:
            step_name, undo_action = self.stack.pop()
            executor_func(undo_action, state)
            compensated_names.append(step_name)

        return compensated_names

# Contributing to Re-Sync

Thank you for your interest in contributing to the Re-Sync coding simulation project!

---

## Development Workflow

1. **Fork and Clone**:
   ```bash
   git clone https://github.com/Meet-pandya106/Resync-App.git
   cd Resync-App
   ```

2. **Branching Model**:
   - Create a feature branch with descriptive naming (`feature/new-scenario-dag`, `fix/ipc-handler`).

3. **Environment Setup**:
   - Copy `.env.example` to `.env` and configure local test credentials.
   - Run `npm install`.

4. **Testing Standards**:
   - All proposed code changes must pass the automated regression suite without regression:
     ```bash
     npm test
     ```
   - All direct and transitive dependencies must pass security audit verification:
     ```bash
     npm audit --audit-level=high
     ```

5. **Pull Request Checklist**:
   - [ ] No hardcoded keys or secret tokens are present in committed code.
   - [ ] Content Security Policy compliance is maintained in modified HTML templates.
   - [ ] Automated Jest unit/integration tests cover new API endpoints.
   - [ ] Code follows existing modular architecture and defensive practices.

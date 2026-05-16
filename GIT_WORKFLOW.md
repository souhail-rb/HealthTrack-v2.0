# HealthTrack Git Workflow

## Overview
This workflow is designed for a small Django team working on the `healthtrack` project.
It keeps the codebase stable, makes review easy, and avoids conflicts.

## Branches
- `main`
  - Production-ready code only.
  - Always deployable.
- `develop` (optional)
  - Integration branch for completed features before they go to `main`.
  - Useful if multiple features are merged together for a release.
- `feature/<name>`
  - New functionality or enhancements.
  - Example: `feature/auth-improvements`, `feature/dashboard-stats`.
- `bugfix/<name>`
  - Fixes for non-urgent bugs.
  - Example: `bugfix/exercise-save-error`.
- `hotfix/<name>`
  - Urgent production fixes that must go directly to `main`.
  - Example: `hotfix/login-crash`.

## Workflow Steps
1. Sync with remote
   - `git checkout main`
   - `git pull origin main`
   - If using `develop`: `git checkout develop` then `git pull origin develop`
2. Create a focused branch
   - `git checkout -b feature/your-task`
3. Work in small commits
   - Stage only related changes.
   - Commit with clear messages.
4. Push the branch
   - `git push origin feature/your-task`
5. Open a pull request (PR)
   - Target branch: `develop` or `main`.
   - Describe what changed and why.
   - Reference issue numbers if available.
6. Review and revise
   - Team members review the PR.
   - Address feedback and update the branch.
7. Merge after approval
   - Merge into `develop` or `main`.
   - If using `develop`, eventually merge `develop` into `main`.
8. Clean up
   - Delete the branch after merge.
   - `git branch -d feature/your-task`

## Commit Message Style
- Use present tense and be specific.
- Examples:
  - `Add admin dashboard summary cards`
  - `Fix exercise completion count logic`
  - `Update tracker CSS and responsive layout`

## Recommended File Rules
- Commit model changes and migrations together.
- Update `requirements.txt` for new Python packages.
- Do not commit local SQLite files or environment files.
- Add or verify `.gitignore` covers:
  - `db.sqlite3`
  - `__pycache__/`
  - `*.pyc`
  - `venv/` or `myenv/`
  - IDE files like `.vscode/`

## Pull Request Checklist
- [ ] Code runs locally
- [ ] No obvious lint or syntax errors
- [ ] Database migrations added if models changed
- [ ] `requirements.txt` updated if dependencies changed
- [ ] Templates and static files included in the branch
- [ ] Description and testing notes provided

## Suggested Branching Diagram
```mermaid
flowchart LR
  A[main] --> B[develop]
  B --> C[feature/<name>]
  B --> D[bugfix/<name>]
  C --> E[Pull Request]
  D --> E
  E --> B
  B --> F[main]
  G[hotfix/<name>] --> H[Pull Request]
  H --> A
```

## Example Commands
- Create branch: `git checkout -b feature/dashboard-stats`
- List branches: `git branch` (local) or `git branch -a` (all)
- Push branch: `git push origin feature/dashboard-stats`
- Pull remote updates: `git pull origin main`
- Merge locally: `git checkout main` then `git merge feature/dashboard-stats`
- Fix tracking (if .gitignore is ignored): `git rm -r --cached . && git add . && git commit -m "Fix ignored files"`
- Unstage all staged changes: `git restore --staged .`
- Unstage a specific file: `git restore --staged <file>`

## Team Tips
- Frequently pull `main`/`develop` before you start work.
- Keep feature branches scoped to one task.
- Review each other’s code to share knowledge.
- Use issue or task IDs in branch names when possible.

---

This workflow helps keep the `healthtrack` repo organized and makes collaboration smoother for the whole team.

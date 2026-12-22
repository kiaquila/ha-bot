# Plan: Cryptography Major Refresh

## Summary

Keep Dependabot's `cryptography` major update intact, add the required feature memory, and validate the Fernet persistence boundary with the repository's normal tests and review gate.

## Technical Context

- changed path: `requirements.txt`
- changed dependency: `cryptography`
- used API boundary: `cryptography.fernet.Fernet` and `InvalidToken`
- application, state-format, data-model, and deployment changes: none

## Scope Boundaries

- in scope: the exact `cryptography` pin, feature memory, persistence regression tests, local preflight, required checks, and current-head review evidence
- out of scope: bot source changes, key or cipher migration, package-management migration, lockfile introduction, and deployment changes

## Constitution Check

- Spec-first: this complete feature-memory folder accompanies the protected dependency change.
- Testable boundaries: existing persistence tests exercise Fernet encryption, decryption, invalid keys, absent keys, and wrong-key recovery.
- PR-only: all changes stay on the existing Dependabot PR branch in an isolated worktree.
- Simplicity: no code path or cryptographic abstraction is added.
- Deployability: the exact pin retains reproducible production installs.

## Verification

| Acceptance criterion | Evidence |
| --- | --- |
| AC-001 | Diff review of `requirements.txt` |
| AC-002 | Local persistence tests within `pnpm run preflight` |
| AC-003 | Final diff contains only `requirements.txt` and this feature-memory folder |
| AC-004 | Local `pnpm run preflight` plus final required GitHub checks |
| AC-005 | Current-head Codex outcome and GraphQL review-thread count |

## Risks

- A major cryptography release could alter Fernet compatibility; mitigate with the exact pin, persistence regression suite, full preflight, OSV scan, required CI, and current-head review.

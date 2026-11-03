# Plan: Certifi Patch Refresh

## Summary

Keep Dependabot's `certifi` patch update intact, add the required feature memory, and validate the update with the repository's normal tests and review gate.

## Technical Context

- changed path: `requirements.txt`
- changed dependency: `certifi`
- application, data-model, and deployment changes: none

## Scope Boundaries

- in scope: the exact `certifi` pin, feature memory, local preflight, required checks, and current-head review evidence
- out of scope: bot source changes, package-management migration, lockfile introduction, and deployment changes

## Constitution Check

- Spec-first: this complete feature-memory folder accompanies the protected dependency change.
- Testable boundaries: preflight exercises the repository's Python and policy checks.
- PR-only: all changes stay on the existing Dependabot PR branch in an isolated worktree.
- Simplicity: no code path or dependency-management abstraction is added.
- Deployability: the exact pin retains reproducible production installs.

## Verification

| Acceptance criterion | Evidence |
| --- | --- |
| AC-001 | Diff review of `requirements.txt` |
| AC-002 | Diff confirms application and deployment files are unchanged |
| AC-003 | Final diff contains only `requirements.txt` and this feature-memory folder |
| AC-004 | Local `pnpm run preflight` plus final required GitHub checks |
| AC-005 | Current-head Codex outcome and GraphQL review-thread count |

## Risks

- A patch release could introduce a runtime regression; mitigate with the exact pin, full preflight, OSV scan, required CI, and current-head review.

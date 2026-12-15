# Plan: Setup Node Minor Refresh

## Summary

Keep Dependabot's `actions/setup-node` update intact, add the required feature memory, and validate unchanged workflow behavior through repository checks and current-head review.

## Technical Context

- changed paths: `.github/workflows/ci.yml`, `.github/workflows/deploy-production.yml`
- changed action: `actions/setup-node`
- application and data changes: none

## Scope Boundaries

- in scope: the immutable action-revision update, feature memory, local preflight, required checks, and current-head review evidence
- out of scope: workflow redesign, permissions, secrets, schedules, application source, and deployment targets

## Constitution Check

- Spec-first: this complete feature-memory folder accompanies the protected production workflow change.
- Testable boundaries: preflight and required GitHub checks exercise the workflow definitions and repository guardrails.
- PR-only: all changes stay on the existing Dependabot PR branch in an isolated worktree.
- Simplicity: no workflow structure or runtime code is added.
- Deployability: immutable action pins and all existing inputs remain unchanged.

## Verification

| Acceptance criterion | Evidence |
| --- | --- |
| AC-001 | Diff confirms both setup-node pins use 7.2.0 with unchanged inputs |
| AC-002 | Diff confirms workflow structure and deployment behavior are unchanged |
| AC-003 | Final diff contains only the two workflow files and this feature-memory folder |
| AC-004 | Local `pnpm run preflight` plus final required GitHub checks |
| AC-005 | Current-head Codex outcome and GraphQL review-thread count |

## Risks

- Upstream action behavior could change; immutable SHAs, unchanged inputs, preflight, required checks, and current-head review constrain that risk.

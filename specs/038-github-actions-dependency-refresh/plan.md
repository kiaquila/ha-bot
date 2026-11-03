# Plan: GitHub Actions Dependency Refresh

## Summary

Keep Dependabot's action updates intact, add the required feature memory, and validate the unchanged workflow behavior through repository checks and current-head review.

## Technical Context

- changed paths: `.github/workflows/ci.yml`, `.github/workflows/deploy-production.yml`
- changed actions: `actions/setup-python`, `docker/login-action`
- application and data changes: none

## Scope Boundaries

- in scope: immutable action-revision updates, feature memory, local preflight, required checks, and current-head review evidence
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
| AC-001 | Diff confirms both setup-python pins use 7.1.0 with unchanged inputs |
| AC-002 | Diff confirms login-action uses 4.7.0 with unchanged inputs |
| AC-003 | Final diff contains only the two workflow files and this feature-memory folder |
| AC-004 | Local `pnpm run preflight` plus final required GitHub checks |
| AC-005 | Current-head Codex outcome and GraphQL review-thread count |

## Risks

- Upstream action behavior could change; immutable SHAs, unchanged inputs, preflight, required checks, and current-head review constrain that risk.

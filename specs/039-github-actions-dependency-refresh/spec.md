# Spec: GitHub Actions Dependency Refresh

## Goal

Update the requested GitHub Actions releases while preserving CI and production deployment behavior.

## Scope

In scope:

- Update `pnpm/action-setup` from 6.1.0 to 6.1.1 in CI and deployment workflows.
- Update `docker/login-action` from 4.7.0 to 4.8.0 in the deployment workflow.
- Retain immutable action SHAs and verify the update through local preflight and required GitHub checks.

Out of scope:

- Changes to workflow triggers, permissions, inputs, ordering, or deployment behavior.
- Application changes, unrelated action updates, or deployment credential changes.

## Acceptance Criteria

1. Both `pnpm/action-setup` references use the immutable 6.1.1 revision with their existing inputs unchanged.
2. `docker/login-action` uses the immutable 4.8.0 revision with its existing inputs unchanged.
3. The PR diff is limited to the intended action pins and this feature-memory folder.
4. Local preflight and all required GitHub checks pass on the final PR head.
5. A current-head Codex review completes with no unresolved review threads.

## Negative Scenarios

1. No action becomes unpinned and no unrelated action is updated.
2. The update must not change workflow permissions, secrets, triggers, or deployment targets.
3. The PR must not merge with stale, queued, missing, or failed required checks.

## Success Criteria

- `pnpm run preflight` passes locally.
- `baseline-checks`, `guard`, `osv-scan`, and `AI Review` are green on the final head.
- GitHub reports the PR mergeable with zero unresolved review threads.

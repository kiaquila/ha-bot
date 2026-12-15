# Spec: Setup Node Minor Refresh

## Goal

Update `actions/setup-node` to the requested minor release while preserving CI and production deployment behavior.

## Scope

In scope:

- Update `actions/setup-node` from 7.1.0 to 7.2.0 in the CI and deployment workflows.
- Retain the immutable action SHA and verify the update through local preflight and required GitHub checks.

Out of scope:

- Changes to workflow triggers, permissions, inputs, ordering, or deployment behavior.
- Application changes, unrelated action updates, or deployment credential changes.

## Acceptance Criteria

1. Both `actions/setup-node` references use the immutable 7.2.0 revision with their existing inputs unchanged.
2. Workflow triggers, permissions, ordering, and deployment behavior remain unchanged.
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

# Spec: Certifi Patch Refresh

## Goal

Update `certifi` to the requested patch release without changing HA Bot behavior.

## Scope

In scope:

- Update `certifi` from 2026.10.19 to 2026.10.23.
- Retain the exact version pin and verify the update through local preflight and required GitHub checks.

Out of scope:

- Changes to Telegram handlers, appointment polling, persistence, or deployment configuration.
- Dependency restructuring, lockfile introduction, or unrelated dependency updates.

## Acceptance Criteria

1. `requirements.txt` pins `certifi` 2026.10.23.
2. Application source and deployment configuration remain unchanged.
3. The PR diff is limited to the intended pin and this feature-memory folder.
4. Local preflight and all required GitHub checks pass on the final PR head.
5. A current-head Codex review completes with no unresolved review threads.

## Negative Scenarios

1. No dependency becomes unpinned and no unrelated dependency is updated.
2. The update must not change runtime behavior or weaken repository controls.
3. The PR must not merge with stale, queued, missing, or failed required checks.

## Success Criteria

- `pnpm run preflight` passes locally.
- `baseline-checks`, `guard`, `osv-scan`, and `AI Review` are green on the final head.
- GitHub reports the PR mergeable with zero unresolved review threads.

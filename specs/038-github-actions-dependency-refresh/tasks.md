# Tasks: GitHub Actions Dependency Refresh

## Setup

- [x] Confirm the Dependabot PR head and grouped action changes.
- [x] Isolate the PR branch in a dedicated worktree.

## Implementation

- [x] Retain the requested immutable action pins.
- [x] Add complete feature memory for the protected workflow change.
- [x] Keep workflow behavior, permissions, triggers, and inputs unchanged.

## Verification

- [x] Run `pnpm run preflight` on the final local tree (58 Python and 85 Node tests passed).
- [ ] Confirm all required GitHub checks are green on the final head.
- [ ] Confirm the current-head Codex review has no unresolved findings or threads.

## Process Memory

### Decisions

- Keep both compatible action updates grouped in the existing Dependabot PR.
- Preserve immutable SHAs and avoid unrelated workflow changes.

### Known Issues

- The original Dependabot head failed `guard` because the production workflow is protected and the PR had no complete feature-memory folder.
- After PR #38 merged, this branch was synchronized with `origin/main` before final validation.

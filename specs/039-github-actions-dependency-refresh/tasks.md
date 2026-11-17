# Tasks: GitHub Actions Dependency Refresh

## Setup

- [x] Confirm the Dependabot PR head and grouped action changes.
- [x] Isolate the PR branch in a dedicated worktree.

## Implementation

- [x] Retain the requested immutable action pins.
- [x] Add complete feature memory for the protected workflow change.
- [x] Keep workflow behavior, permissions, triggers, and inputs unchanged.

## Verification

- [x] Run `pnpm run preflight` on the final local tree (58 Python and 86 AI Review tests passed).
- [ ] Confirm all required GitHub checks are green on the final head.
- [ ] Confirm the current-head Codex review has no unresolved findings or threads.

## Process Memory

### Decisions

- Keep both compatible action updates grouped in the existing Dependabot PR.
- Preserve immutable SHAs and avoid unrelated workflow changes.

### Known Issues

- The original Dependabot head failed `guard` because the production workflow is protected and the PR had no complete feature-memory folder.
- The first Codex review misattributed a commit outside this PR. The two PR commits were verified, the Codex-assisted commit includes the required trailer, and the review thread was resolved with that evidence.
- The first post-resolution gate rerun remained pending because its structured summary still reflected the now-resolved thread; a new head is used for fresh review evidence instead of duplicating a same-head request.

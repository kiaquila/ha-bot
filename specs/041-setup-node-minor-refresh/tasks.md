# Tasks: Setup Node Minor Refresh

## Setup

- [x] Confirm the Dependabot PR head and action changes.
- [x] Isolate the PR branch in a dedicated worktree.

## Implementation

- [x] Retain the requested immutable `actions/setup-node` pins.
- [x] Add complete feature memory for the protected workflow change.
- [x] Keep workflow behavior, permissions, triggers, and inputs unchanged.

## Verification

- [x] Run `pnpm run preflight` on the final local tree (58 Python and 86 Node tests passed).
- [ ] Confirm all required GitHub checks are green on the final head.
- [ ] Confirm the current-head Codex review has no unresolved findings or threads.

## Process Memory

### Decisions

- Keep both action references grouped in the existing Dependabot PR.
- Preserve immutable SHAs and avoid unrelated workflow changes.

### Known Issues

- The original Dependabot head failed `guard` because the production workflow is protected and the PR had no complete feature-memory folder.
- The original `AI Review` run failed because no trusted current-head review request marker had been recorded.

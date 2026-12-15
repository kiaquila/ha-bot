# Tasks: IDNA Minor Refresh

## Setup

- [x] Confirm the Dependabot PR head and dependency change.
- [x] Isolate the PR branch in a dedicated worktree.

## Implementation

- [x] Retain the requested exact `idna` pin.
- [x] Add complete feature memory for the protected dependency change.
- [x] Keep application and deployment source unchanged.

## Verification

- [x] Run `pnpm run preflight` on the final local tree (58 Python and 86 Node tests passed).
- [ ] Confirm all required GitHub checks are green on the final head.
- [ ] Confirm the current-head Codex review has no unresolved findings or threads.

## Process Memory

### Decisions

- Keep the minor update in the existing Dependabot PR.
- Preserve the exact pin and avoid application changes.

### Known Issues

- The original Dependabot head failed `guard` because `requirements.txt` is protected and the PR had no complete feature-memory folder.
- The original `AI Review` run failed because no trusted current-head review request marker had been recorded.

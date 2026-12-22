# Tasks: Cryptography Major Refresh

## Setup

- [x] Confirm the Dependabot PR head and dependency change.
- [x] Isolate the PR branch in a dedicated worktree.
- [x] Rebase the PR branch onto the latest `origin/main` after PR #46 merged.
- [x] Confirm the application uses only the Fernet persistence boundary from `cryptography`.

## Implementation

- [x] Retain the requested exact `cryptography` pin.
- [x] Add complete feature memory for the protected dependency change.
- [x] Keep application, state format, and deployment source unchanged.

## Verification

- [x] Run `pnpm run preflight` on the final local tree (58 Python and 86 Node tests passed).
- [ ] Confirm all required GitHub checks are green on the final head.
- [ ] Confirm the current-head Codex review has no unresolved findings or threads.

## Process Memory

### Decisions

- Keep the major update in the existing Dependabot PR.
- Preserve the exact pin and existing Fernet API boundary without application changes.
- Rebase after PR #46 so the final branch retains the newly merged `idna` 3.22 pin.

### Known Issues

- The original Dependabot head failed `guard` because `requirements.txt` is protected and the PR had no complete feature-memory folder.
- The original `AI Review` run failed because no trusted current-head review request marker had been recorded.

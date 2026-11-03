# Tasks: Certifi Patch Refresh

## Setup

- [x] Confirm the Dependabot PR head and dependency change.
- [x] Isolate the PR branch in a dedicated worktree.

## Implementation

- [x] Retain the requested exact `certifi` pin.
- [x] Add complete feature memory for the protected dependency change.
- [x] Keep application and deployment source unchanged.

## Verification

- [x] Run `pnpm run preflight` on the final local tree (58 Python and 85 Node tests passed).
- [ ] Confirm all required GitHub checks are green on the final head.
- [ ] Confirm the current-head Codex review has no unresolved findings or threads.

## Process Memory

### Decisions

- Keep the patch update in the existing Dependabot PR.
- Preserve the exact pin and avoid application changes.

### Known Issues

- The original Dependabot head failed `guard` because `requirements.txt` is protected and the PR had no complete feature-memory folder.
- The first Codex review requested the missing feature memory and questioned assisted-commit attribution. The feature memory is now present, the Codex-assisted commit has the required trailer, both review threads are resolved, and the follow-up review reported no new issues.
- The first post-fix AI Review gate remained pending because its structured state retained the resolved historical findings; this review follow-up records their resolution for a fresh final-head review.

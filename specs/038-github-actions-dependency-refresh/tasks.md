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
- The first Codex review requested the missing feature memory and cited a commit that is not present in this PR. The feature memory is now present, both Codex-assisted commits have the required trailer, both review threads are resolved, and the follow-up review reported no new issues.
- The first post-fix AI Review state retained the resolved historical findings; this review follow-up records their resolution for a fresh final-head review.

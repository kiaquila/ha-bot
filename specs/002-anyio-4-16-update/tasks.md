# Tasks: AnyIO 4.16 Update

## Setup

- [x] T001 Confirm the Dependabot PR head and target dependency version.
- [x] T002 Review repository dependency-update guardrails.

## Implementation

- [x] T003 Pin `anyio` to 4.16.0 in `requirements.txt`.
- [x] T004 Add complete feature memory for the dependency update.
- [x] T005 Keep application source unchanged.

## Verification

- [x] T006 Run local `pnpm run preflight`.
- [ ] T007 Confirm required GitHub checks pass on the final head.
- [ ] T008 Confirm final-head Codex Review passes with no unresolved threads.

## Process Memory

### Dead Ends

- The original Dependabot head failed `guard` because `requirements.txt` changed without a complete feature-memory update.

### Decisions

- Keep the change dependency-only and document it in a dedicated feature folder.
- Resolve the original Codex feature-memory finding with this folder.
- Keep the required AI co-author trailer on the Codex-assisted commit; the dependency commit remains attributed to Dependabot.

### Known Issues

- None known before final CI and review complete.

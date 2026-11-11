# Tasks: AnyIO 4.16 Update

## Setup

- [x] T001 Confirm the Dependabot PR head and target dependency version.
- [x] T002 Review repository dependency-update guardrails.

## Implementation

- [x] T003 Pin `anyio` to 4.16.0 in `requirements.txt`.
- [x] T004 Add complete feature memory for the dependency update.
- [x] T005 Keep application source unchanged.
- [x] T006 Normalize the exact trusted Codex `<details>` summary format.
- [x] T007 Require immutable exact-head receipt corroboration for resolved findings.
- [x] T008 Add accepted and blocked regression cases for the new summary format.
- [x] T009 Normalize the details envelope in persistent code and security finding readers.
- [x] T010 Preserve unresolved security findings across newer code-only summaries.
- [x] T011 Keep resolved details summaries eligible for receipt corroboration.
- [x] T012 Block a SHA-less legacy pass followed by an uncorroborated resolved summary.
- [x] T014 Apply code and security completion-clock validation to resolved findings.
- [x] T015 Reject resolved summaries with future or missing completion clocks.

## Verification

- [x] T013 Run local `pnpm run preflight` after the receipt-corroboration fix.
- [x] T016 Run local `pnpm run preflight` after the completion-clock fix.
- [ ] T017 Confirm required GitHub checks pass on the final head.
- [ ] T018 Confirm final-head Codex Review passes with no unresolved threads.

## Process Memory

### Dead Ends

- The original Dependabot head failed `guard` because `requirements.txt` changed without a complete feature-memory update.

### Decisions

- Keep the change dependency-only and document it in a dedicated feature folder.
- Resolve the original Codex feature-memory finding with this folder.
- Keep the required AI co-author trailer on the Codex-assisted commit; the dependency commit remains attributed to Dependabot.
- Accept resolved historical findings only when the trusted bot supplies an immutable exact-head receipt and GitHub reports no unresolved Codex threads.
- Normalize the trusted details envelope before both current-verdict and persistent-finding evaluation.

### Known Issues

- The existing trusted parser did not recognize Codex's new outer `<details>` summary presentation; regression coverage now pins that exact format.
- The first implementation normalized only the current classifier; Codex review identified and regression-tested the persistent security-state gap.
- The persistent-finding fix initially discarded resolved details before receipt corroboration; candidate selection now preserves that gate check.
- Resolved details initially bypassed completion-clock validation; they now share the clean-summary clock invariants.

# Tasks: Update Certifi

## Setup

- [x] T001 Confirm the Dependabot PR head and changed dependency.
- [x] T002 Identify the repository feature-memory requirement.

## Implementation

- [x] T003 Keep the `certifi` update at `2026.11.20`.
- [x] T004 Add complete feature-memory evidence for the dependency change.
- [x] T005 Keep bot source and unrelated dependencies unchanged.

## Verification

- [x] T006 Run local preflight.
- [ ] T007 Confirm all required GitHub checks pass for the final head.
- [x] T008 Confirm AI Review completes with no unresolved blocking findings.

## Process Memory

### Decisions

- Treat the Dependabot patch release as a dependency-maintenance change with no application code modifications.
- Use the repository's standard preflight and protected checks as merge evidence.

### Known Issues

- None.

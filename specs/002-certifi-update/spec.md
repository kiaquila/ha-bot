# Spec: Update Certifi

## Goal

Update the pinned `certifi` release while preserving the bot's existing behavior and repository guardrails.

## Scope

In scope:

- Update the `certifi` pin in `requirements.txt` from `2026.10.23` to `2026.11.20`.
- Verify the dependency set with the repository preflight and GitHub checks.

Out of scope:

- Bot behavior changes.
- Refactoring Telegram handlers or Hospital Aleman API logic.
- Updating unrelated dependencies.

## User Story

As a maintainer, I want the current patch release of `certifi`, so that the bot uses the latest pinned certificate authority bundle without changing application logic.

## Acceptance Criteria

1. Given the current dependency set, when dependencies are installed, then `certifi==2026.11.20` is selected.
2. Given the dependency-only change, when repository checks run, then preflight, CI, and OSV scanning pass.
3. Given the update is reviewed, when the diff is inspected, then no bot source code or unrelated dependency is changed.

## Negative Scenarios

1. Given the new pin is unavailable or incompatible, when dependency validation runs, then the PR remains unmerged until the failure is resolved.

## Requirements

- FR-001: Pin `certifi` to `2026.11.20`.
- FR-002: Keep the change limited to the dependency pin and its required feature-memory evidence.

## Success Criteria

- SC-001: `pnpm run preflight` passes locally.
- SC-002: Required GitHub checks pass for the final PR head.
- SC-003: AI Review completes without unresolved blocking findings.

## Assumptions

- `certifi` patch releases remain compatible with the current Python dependency set.

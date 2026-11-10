# Spec: AnyIO 4.16 Update

## Goal

Keep the bot's pinned asynchronous runtime dependency current while preserving existing behavior.

## Scope

In scope:

- Update the `anyio` pin in `requirements.txt` from 4.15.1 to 4.16.0.
- Verify repository checks and dependency scanning.

Out of scope:

- Bot logic, Telegram handlers, and Hospital Aleman integration changes.
- Adoption of new AnyIO 4.16 APIs.

## Acceptance Criteria

1. Given the project installs pinned Python dependencies, when dependencies are installed, then AnyIO 4.16.0 is selected.
2. Given the dependency-only change, when repository validation runs, then preflight, CI, guard, and OSV checks pass without bot source changes.

## Negative Scenarios

1. Given AnyIO 4.16 introduces new behavior and APIs, when this update is merged, then the bot does not depend on or introduce those APIs.

## Requirements

- FR-001: Pin `anyio==4.16.0` in `requirements.txt`.
- FR-002: Keep application source unchanged.

## Success Criteria

- SC-001: `pnpm run preflight` passes.
- SC-002: Required GitHub checks pass on the final PR head.

## Assumptions

- AnyIO 4.16.0 remains compatible with the currently pinned Telegram bot stack.

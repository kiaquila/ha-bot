# Spec: AnyIO 4.16 Update

## Goal

Keep the bot's pinned asynchronous runtime dependency current while preserving existing behavior.

## Scope

In scope:

- Update the `anyio` pin in `requirements.txt` from 4.15.1 to 4.16.0.
- Verify repository checks and dependency scanning.
- Accept the exact trusted Codex `<details>` summary format without weakening unresolved-finding checks.

Out of scope:

- Bot logic, Telegram handlers, and Hospital Aleman integration changes.
- Adoption of new AnyIO 4.16 APIs.
- Acceptance of unknown AI review formats or unresolved review findings.

## Acceptance Criteria

1. Given the project installs pinned Python dependencies, when dependencies are installed, then AnyIO 4.16.0 is selected.
2. Given the dependency-only change, when repository validation runs, then preflight, CI, guard, and OSV checks pass without bot source changes.
3. Given Codex reports historical findings as resolved in its trusted `<details>` summary, when the current head also has an immutable exact-head receipt and no unresolved Codex threads, then the AI Review gate passes.

## Negative Scenarios

1. Given AnyIO 4.16 introduces new behavior and APIs, when this update is merged, then the bot does not depend on or introduce those APIs.
2. Given the Codex summary is malformed, reports unresolved findings, lacks exact-head evidence, or has an unresolved Codex thread, when the AI Review gate runs, then it remains blocked.

## Requirements

- FR-001: Pin `anyio==4.16.0` in `requirements.txt`.
- FR-002: Keep application source unchanged.
- FR-003: Recognize only the exact trusted Codex `<details>` summary envelope.
- FR-004: Require an immutable exact-head receipt before resolved historical findings can satisfy the gate.

## Success Criteria

- SC-001: `pnpm run preflight` passes.
- SC-002: Required GitHub checks pass on the final PR head.
- SC-003: AI Review regression tests cover accepted and blocked `<details>` summary cases.

## Assumptions

- AnyIO 4.16.0 remains compatible with the currently pinned Telegram bot stack.

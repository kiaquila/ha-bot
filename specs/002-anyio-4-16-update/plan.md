# Plan: AnyIO 4.16 Update

## Summary

Accept Dependabot's AnyIO 4.16.0 pin, add the required feature memory, and restore compatibility with the trusted Codex summary format observed on the PR.

## Technical Context

- runtime: Python Telegram worker
- dependency: `anyio` 4.16.0
- product path: `requirements.txt`
- application source changes: none
- review gate: `scripts/ai-review-helpers.mjs` and `scripts/ai-review-gate.mjs`

## Scope Boundaries

- in scope: the AnyIO pin, complete feature memory, exact Codex `<details>` summary parsing, and regression coverage
- out of scope: bot behavior, deployment, data, API changes, and relaxed handling of unresolved review evidence

## Constitution Check

- Spec-first: the dependency change is accompanied by complete feature memory.
- Testable boundaries: local preflight and GitHub checks validate the update.
- PR-only: all changes remain on the Dependabot PR branch.
- Simplicity: the review change normalizes one exact service-owned presentation and reuses existing strict validation.

## Verification

| Acceptance criterion | Evidence |
| --- | --- |
| AC-001 | `requirements.txt` contains exactly `anyio==4.16.0` |
| AC-002 | Local `pnpm run preflight` and required GitHub checks |
| AC-003 | AI Review tests require exact-head receipt plus resolved Codex threads |

Negative scenario evidence:

- The PR diff contains no changes to `bot.py` or other application source.
- Negative AI Review fixtures remain blocked for malformed, unresolved, stale, or uncorroborated evidence.

## Risks

- A transitive compatibility issue could appear only at runtime; mitigate with the existing Python compile check and CI dependency installation.
- Review-format parsing could accidentally broaden accepted evidence; mitigate with exact envelope matching and blocked-path regression tests.

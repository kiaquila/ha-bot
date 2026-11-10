# Plan: AnyIO 4.16 Update

## Summary

Accept Dependabot's AnyIO 4.16.0 pin and add the feature-memory evidence required for a product-path dependency change.

## Technical Context

- runtime: Python Telegram worker
- dependency: `anyio` 4.16.0
- product path: `requirements.txt`
- application source changes: none

## Scope Boundaries

- in scope: the AnyIO pin and complete feature memory
- out of scope: bot behavior, deployment, data, and API changes

## Constitution Check

- Spec-first: the dependency change is accompanied by complete feature memory.
- Testable boundaries: local preflight and GitHub checks validate the update.
- PR-only: all changes remain on the Dependabot PR branch.
- Simplicity: no new abstraction or runtime code is introduced.

## Verification

| Acceptance criterion | Evidence |
| --- | --- |
| AC-001 | `requirements.txt` contains exactly `anyio==4.16.0` |
| AC-002 | Local `pnpm run preflight` and required GitHub checks |

Negative scenario evidence:

- The PR diff contains no changes to `bot.py` or other application source.

## Risks

- A transitive compatibility issue could appear only at runtime; mitigate with the existing Python compile check and CI dependency installation.

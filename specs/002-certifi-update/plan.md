# Plan: Update Certifi

## Summary

Accept Dependabot's `certifi` pin update and add the feature-memory evidence required by repository guardrails.

## Technical Context

- runtime: Python Telegram worker
- dependency: `certifi`
- product path: `requirements.txt`
- data changes: none

## Scope Boundaries

- in scope: the `certifi` pin and required feature-memory evidence
- out of scope: bot logic, deployment behavior, user state, and unrelated packages

## Constitution Check

- Spec-first: this folder provides the complete feature memory for the product-path change.
- Testable boundaries: repository preflight and GitHub checks validate the update.
- PR-only: all changes remain on the Dependabot PR branch.
- Simplicity: no application abstraction or runtime code is added.
- Deployability: the worker dependency remains explicitly pinned.

## Verification

| Acceptance criterion | Evidence |
| --- | --- |
| AC-001 | `requirements.txt` contains `certifi==2026.11.20` |
| AC-002 | Local `pnpm run preflight` and required GitHub checks |
| AC-003 | PR diff contains no bot source changes or unrelated dependency updates |

Negative scenario evidence:

- Failed dependency or CI checks block merge through branch protection.

## Risks

- A certificate bundle update could expose upstream TLS compatibility issues; mitigate with CI and the existing bot test suite.

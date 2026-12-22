# Spec: Cryptography Major Refresh

## Goal

Update `cryptography` to the requested major release while preserving HA Bot's Fernet-backed state persistence.

## Scope

In scope:

- Update `cryptography` from 50.0.2 to 51.0.1 in `requirements.txt`.
- Retain the exact version pin and verify Fernet encryption, decryption, key handling, and persistence behavior.

Out of scope:

- Changes to Telegram handlers, appointment polling, state format, or deployment configuration.
- Cryptographic algorithm migration, key rotation, dependency restructuring, or unrelated dependency updates.

## Acceptance Criteria

1. `requirements.txt` pins `cryptography` 51.0.1 and preserves the other dependency pins.
2. Existing Fernet-backed state persistence tests pass without application changes.
3. The PR diff is limited to the intended pin and this feature-memory folder.
4. Local preflight and all required GitHub checks pass on the final PR head.
5. A current-head Codex review completes with no unresolved review threads.

## Negative Scenarios

1. Invalid or absent Fernet keys must continue to disable persistence safely.
2. Stored credentials must not be written in plaintext or become unreadable with a valid unchanged key.
3. The update must not add DSA usage, change the persisted state format, or weaken repository controls.
4. The PR must not merge with stale, queued, missing, or failed required checks.

## Success Criteria

- `pnpm run preflight` passes locally, including the persistence regression tests.
- `baseline-checks`, `guard`, `osv-scan`, and `AI Review` are green on the final head.
- GitHub reports the PR mergeable with zero unresolved review threads.

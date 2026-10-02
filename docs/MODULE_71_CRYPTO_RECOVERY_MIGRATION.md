# Module 71 — Crypto Recovery & Migration

## Status

| Area | Status |
|------|--------|
| Version registry | **IMPLEMENTED** |
| Migration planner | **IMPLEMENTED** |
| v1→v2 Double Ratchet migration | **BLOCKED** (depends on Module 70) |
| Encrypted cloud key backup | **BLOCKED** (not designed; no admin recovery) |
| Lost-device revoke → re-establish | **IMPLEMENTED** (device APIs + client session wipe) |
| Security reset (local wipe) | **PARTIAL** (client wipe helpers; UX varies) |

## Version registry

`packages/crypto/src/protocol/registry.ts` — single source for:

* version, algorithm suite, formats, supported clients, migration strategy, capabilities

## Migration safety

`planMigration(from, to)`:

* Never sets `safe_to_retire_old: true` until a supported target exists and verification succeeds.
* v1→v2 returns `UNSUPPORTED` / `blocked_pending_gate1` and preserves old state.

## Recovery options (supported)

* Re-establish X3DH session with partner devices
* Device-to-device (new device + partner handshake)
* Revoke lost device (server-authoritative)
* Security reset (local key wipe + re-register device)

**Not supported:** admin decrypt, server-held private keys, password-reset-as-E2EE-recovery.

## Philosophy

```text
Account password recovery ≠ E2EE private-key recovery
```

Password reset (Module 72) revokes auth sessions only; durable local crypto state is untouched until the user wipes the device or revokes it.

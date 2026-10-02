# Module 56 — Mobile App Lock & Biometrics

**Status:** IMPLEMENTED  
**Updated:** 2026-10-02

## Audit findings

No app-lock layer existed. Session auth and E2EE remain separate.

## State machine

```text
UNLOCKED | LOCK_REQUIRED | AUTHENTICATING | AUTHENTICATED | AUTH_FAILED | AUTH_CANCELLED | LOCKED_OUT
```

Settings (SecureStore): enabled, require biometric, lock when backgrounded, inactivity timeout.

## Lifecycle

Root layout: `AppState` background → lock if configured → privacy shield (Module 57) → biometric unlock via `expo-local-authentication` → restore route without flashing chat.

## Security

- No biometric templates stored.
- Unlock ≠ server auth; lock ≠ logout.
- E2EE keys stay in SecureStore; lock only gates UI.

## Tests

`app-lock.test.ts` — `shouldLockOnBackground` / `isInactivityExpired` pure helpers.

## Remaining

- PIN fallback if product requires it later.
- Device E2E on physical biometric hardware.

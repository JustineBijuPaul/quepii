# Module 57 — Mobile Privacy Shield

**Status:** IMPLEMENTED  
**Updated:** 2026-10-02

## Purpose

Reduce accidental visual exposure when backgrounded / in app switcher. Not a cryptographic guarantee.

## States

```text
NORMAL | SHIELD_ACTIVE | LOCKED | TRANSITIONING
```

## Behavior

- Background → immediate `PrivacyShieldOverlay` (brand + neutral copy)
- Android `FLAG_SECURE` via `expo-screen-capture` when shield/lock settings enabled
- Coordinates with app lock: shield stays until unlock succeeds
- Neutral loading copy in privacy-sensitive paths
- Documented limits: screenshots/screen-record still possible on compromised devices; iOS has no universal FLAG_SECURE equivalent

## Tests

`privacy-shield.test.ts` — state transitions and coordination with lock.

## Remaining

- Screen-recording listener polish per platform OS version.
- Call-screen specific overlay variants.

# Privacy Architecture (App Lock)

## Distinctions

| State | Meaning |
| ----- | ------- |
| App locked | Local UI gate; session/tokens may remain |
| Logged out | Server session revoked |
| Device revoked | Device cannot auth |
| E2EE session ended | Crypto session reset (separate) |

## Web

Tab hide → blur sensitive UI; optional lock requiring WebAuthn or local PIN.  
Browsers cannot guarantee screenshot/screen-recording prevention.

## Mobile

SecureStore-backed PIN + AppState lock overlay.  
Production biometrics must use OS LocalAuthentication / BiometricPrompt.  
FLAG_SECURE / iOS snapshot protections are platform follow-ups — not absolute against external cameras.

## Notification integration

When privacy_mode is generic/hidden, push bodies stay non-descriptive even if app lock is off.

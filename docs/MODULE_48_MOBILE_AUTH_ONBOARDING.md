# Module 48 — Mobile Authentication & Onboarding

**Status:** IMPLEMENTED  
**Updated:** 2026-10-02

## Flows

| Flow | Implementation |
|------|----------------|
| Boot gate | `app/index.tsx` + `src/lib/bootstrap.ts` — no auth flicker |
| Register / login | `app/auth.tsx` — validation, duplicate-tap guard, user-facing errors |
| Device keys | `src/lib/keystore.ts` `loadOrCreateDeviceKeys` (reuse on login) |
| Tokens | SecureStore via `src/lib/session.ts` |
| Refresh on 401 | `src/lib/api.ts` try-refresh then re-auth |
| Profile | `app/profile.tsx` when display name missing |
| Logout | `clearLocalClientState` wipes tokens/keys/sessions/outbox |

## Navigation

`UNAUTHENTICATED → /auth`  
`AUTHENTICATED → /profile | /connect | /chat` based on profile + connection.

Pending invite token survives auth (`quepii.pending.invite_token`).

## Tests

`bootstrap.test.ts` (route hrefs), auth unit coverage via validation paths.

## Limitations

- Password reset not in product API yet.
- Full device E2E on physical hardware NOT VERIFIED in CI.

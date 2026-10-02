# Module 72 — Password Recovery

## Status

| Area | Status |
|------|--------|
| Forgot / reset API | **IMPLEMENTED** |
| Anti-enumeration | **IMPLEMENTED** |
| Hashed single-use tokens | **IMPLEMENTED** |
| Session revocation on reset | **IMPLEMENTED** |
| Web UX | **IMPLEMENTED** |
| Mobile UX + deep links | **IMPLEMENTED** |
| Email provider abstraction | **IMPLEMENTED** |
| Real SMTP/provider delivery | **NOT VERIFIED** (`EMAIL_DELIVERY_MODE=console|noop`) |
| E2EE keys preserved across reset | **IMPLEMENTED** (by design — keys never on server) |

## Flow

```text
POST /v1/auth/password/forgot { email }
  → always generic message
  → if account exists: hashed token in auth_verifications (purpose=recover)
  → email via sendEmail() (console/noop/smtp)

POST /v1/auth/password/reset { token, new_password }
  → validate hash, single-use, TTL
  → argon2id new password
  → revoke all sessions
  → security notification email
```

## Endpoints

* `POST /v1/auth/password/forgot`
* `POST /v1/auth/password/reset`
* Existing: `POST /v1/auth/password/change` (authenticated)

## UI

* Web: `/auth/forgot`, `/auth/reset?token=…`
* Mobile: auth screen modes `forgot` / `reset` + deep link `https://quepii.app/auth/reset`

## Email delivery distinction

| Layer | Status |
|-------|--------|
| Code implemented | Yes (`apps/api/src/infrastructure/email.ts`) |
| Provider configured | Only if `EMAIL_DELIVERY_MODE=smtp` + `EMAIL_SMTP_URL` |
| Real delivery verified | **NOT VERIFIED** — SMTP transport not wired to a provider SDK |

## E2EE interaction

Resetting the account password **does not**:

* upload or unwrap private keys
* destroy durable local ratchet state on devices that still hold keys
* grant administrators decryption ability

It **does** force re-authentication (all refresh tokens revoked).

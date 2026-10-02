# API ↔ Frontend Contract Matrix (Module 95)

Authoritative behavior: **running API**. Clients: `@quepii/api-client`, web/mobile `api.ts` wrappers, Zod `@quepii/validation`.

| Endpoint/Event | Backend | Web | Mobile | Auth | Contract Test |
| -------------- | ------- | --- | ------ | ---- | ------------- |
| POST /v1/auth/register | yes | yes | yes | no | validation + e2e |
| POST /v1/auth/login | yes | yes | yes | no | e2e |
| POST /v1/auth/refresh | yes | yes | yes | refresh | e2e/contract |
| POST /v1/auth/logout | yes | yes | yes | yes | e2e |
| POST /v1/auth/password/forgot | yes | yes | yes | no | e2e |
| POST /v1/auth/password/reset | yes | yes | yes | no | e2e |
| GET /v1/me | yes | yes | yes | yes | contract 401 |
| GET/PATCH /v1/me/profile | yes | yes | yes | yes | security suite |
| POST /v1/connection/invite | yes | yes | yes | yes | e2e |
| POST /v1/connection/redeem | yes | yes | yes | yes | e2e |
| POST /v1/connection/invite/cancel | yes | yes | yes | yes | e2e |
| GET /v1/connection | yes | yes | yes | yes | e2e |
| POST /v1/messages | yes | yes | yes | yes | e2e idempotency |
| GET /v1/conversations/:id/messages | yes | yes | yes | yes | e2e |
| sync cursor API | yes | yes | yes | yes | security/integration |
| POST /v1/media/upload-session | yes | yes | yes | yes | e2e |
| PUT /v1/media/:id/content | yes | yes | yes | yes | security |
| GET /v1/devices + revoke | yes | yes | yes | yes | e2e |
| POST /v1/notifications/devices | yes | yes | yes | yes | PARTIAL live |
| WS /v1/ws | yes | yes | yes | bearer | security |
| Call signaling | yes | yes | yes | yes | NOT VERIFIED media |
| GET /v1/health* | yes | — | — | no | contract |

## Error envelope

```json
{ "error": { "code": "…", "message": "…", "requestId": "…" } }
```

No stack traces / SQL / secrets (contract + security tests).

## Commands

```bash
pnpm test:contract
pnpm test:e2e
```

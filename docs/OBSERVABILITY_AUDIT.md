# Quepii — Observability & Audit (Module 29)

**Updated:** 2026-10-01

## Principle

Observability answers *what happened to which account/device/subsystem* — never *what the couple said*.

### Never log

- Plaintext messages / media / voice notes
- Private keys, session keys, passwords
- Access/refresh tokens, Authorization headers, cookies
- Full signed URLs, push tokens (prefer fingerprints)
- Ciphertext bodies

## Structured logging

Fastify/Pino with redaction paths for authorization, cookies, passwords, tokens, ciphertext fields.

Typical fields:

```json
{
  "level": "info",
  "reqId": "...",
  "event": "MESSAGE_ACCEPTED",
  "accountId": "...",
  "deviceId": "...",
  "conversationId": "...",
  "messageId": "..."
}
```

## Correlation IDs

| ID | Source |
| -- | ------ |
| `requestId` / `X-Request-ID` | Fastify `genReqId` |
| WS `event_id` | Protocol envelope |
| Job id | `deletion_jobs.id` |

## Security events (`security_events`)

Written via `recordSecurityEvent` with metadata sanitization (redact password/token/ciphertext keys; truncate long strings).

Examples recorded across modules:

- Auth login/failure/logout/password change
- Device register/revoke/verify
- Connection create/accept/disconnect
- Block create/remove
- Media delete
- Call lifecycle
- Report created

Owner listing: `GET /v1/security/events` (self-scoped only).

## Audit trail (`audit_events`)

`recordAuditEvent` for sensitive actions (e.g. device revoke, security settings change):

- actor user/device
- action
- resource type/id
- request id
- sanitized metadata

## Metrics

`GET /v1/health/metrics` returns privacy-safe counters:

- `uptime_seconds`
- `ws_local_connections`
- `push_outbox_depth`
- `node_memory_rss`

No account identifiers, tokens, or message content.

## Tracing

Request IDs are the primary correlation mechanism today. Full distributed tracing (OpenTelemetry) may be added later without body capture.

## Alerting (ops guidance)

Alert on:

- Auth failure spikes / rate-limit storms
- Authorization failure bursts
- Push outbox depth growth
- Worker tick failures / deletion dead-letters
- DB/Redis readiness failures (`/ready`)

Alerts must not embed private content.

## Privacy-preserving debugging

Prefer `requestId`, `event_id`, account/device IDs, and error codes. Do not enable body dumping in production.

## Tests

- Security events endpoint owner-scoped
- Metrics free of Bearer/password strings
- Sentinel plaintext absent from push outbox / error bodies

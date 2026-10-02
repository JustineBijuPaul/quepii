# Module 68 — TURN & Calling Infrastructure

## Status

| Area | Status |
|------|--------|
| Ephemeral HMAC TURN credentials | **IMPLEMENTED** |
| Static TURN credentials to clients (prod) | **REMOVED** (startup reject) |
| Auth + couple authorization | **IMPLEMENTED** |
| Rate limiting | **IMPLEMENTED** (Fastify + Redis) |
| coturn HMAC config | **IMPLEMENTED** (local compose profile) |
| Production TURN deployment | **NOT VERIFIED** |
| Real relay call through NAT | **NOT VERIFIED** |

## Architecture

```text
Authenticated Client (active couple)
       |
       | GET|POST /v1/calls/turn-credentials
       v
Quepii API
       | authorize device/session/couple
       | rate-limit
       | HMAC-SHA1(username, TURN_CREDENTIAL)
       v
Short-lived {urls, username, credential, ttl}
       |
       v
coturn (use-auth-secret / --static-auth-secret)
```

Master secret `TURN_CREDENTIAL` never leaves the API/coturn hosts.

## Configuration

| Variable | Role |
|----------|------|
| `STUN_URLS` | Comma-separated STUN URIs |
| `TURN_URLS` | Comma-separated TURN/TURNS URIs |
| `TURN_CREDENTIAL` | coturn shared secret (HMAC) |
| `TURN_CREDENTIAL_TTL_SECONDS` | Default 300 |
| `TURN_USERNAME` | **Forbidden in production** |
| `TURN_ALLOW_STATIC_CREDENTIALS` | Dev-only static path |
| `CALLING_*_TIMEOUT*` | Client guidance timeouts |

Production with `TURN_URLS` set **fails closed** unless `TURN_CREDENTIAL` ≥ 32 chars and no static username.

## Local coturn

```bash
# Ensure TURN_CREDENTIAL matches compose secret
docker compose --profile calls up -d coturn
```

Ports: UDP/TCP `3478`. TLS/TURNS require certs — enable in production deploy (not default local).

## Monitoring

`GET /v1/health/metrics` → `turn.*` counters (issuance / rate denials / stun-only). No credentials logged.

## Evidence

- `apps/api/src/modules/calls/service.ts` — `getTurnCredentials`
- `infrastructure/docker/coturn.conf`
- `apps/api/tests/security/modules-68-72.test.ts`

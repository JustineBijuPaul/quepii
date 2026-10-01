# Realtime Architecture

```text
Clients ──TLS WS──▶ API instances ──Redis pub/sub──▶ peer instances
                         │
                    presence/typing (Redis TTL)
```

## Auth

JWT verified; session + device must be active. Token via Authorization, `Sec-WebSocket-Protocol` bearer, or first-message `auth`.

## Events

Envelope: `{ type, event_id, ts, payload }`. Payloads never include message plaintext.

## Multi-instance

`quepii:ws:fanout` with `origin` pid to avoid double-delivery on publisher instance.

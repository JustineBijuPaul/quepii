# Web Security

## Headers

| Header | Value / note |
|--------|----------------|
| CSP | Strict connect-src to API in prod; no `unsafe-eval` in prod |
| HSTS | Prod only |
| X-Frame-Options | DENY |
| COOP | same-origin |
| CORP | same-site |
| Cache-Control | no-store on app routes |

## Token model

Access/refresh tokens in `sessionStorage` (Bearer). Not HttpOnly cookies yet — XSS remains a residual risk mitigated by CSP + no HTML injection of message content.

## WebSocket

Prefer subprotocol bearer token. Avoid putting JWTs in query strings (logs/Referer).

## Limitations

Browsers cannot guarantee screenshot prevention; extensions can read DOM; IndexedDB is origin-scoped not hardware enclave.

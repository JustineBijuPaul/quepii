# Web Security Acceptance (Module 98)

## Public / client-safe configuration

| Value | Classification |
| ----- | -------------- |
| `NEXT_PUBLIC_API_URL` | Public |
| localhost fallbacks in source | Dev default only; overridden in prod deploy |
| CSP connect-src API/WS origins | Public policy |

## Must never appear in web bundle

| Secret class | Bundle scan (local prod build) |
| ------------ | ------------------------------ |
| JWT signing keys | PASS (absent) |
| Database / Redis URLs | PASS (absent) |
| Vault tokens | PASS (absent) |
| TURN long-lived secrets | PASS (absent) |
| Provider private keys | PASS (absent) |

## Headers (declared)

| Header | Status | Rationale |
| ------ | ------ | --------- |
| Content-Security-Policy | IMPLEMENTED | Pins connect-src in prod; no unsafe-eval in prod |
| Strict-Transport-Security | IMPLEMENTED (prod build) | max-age 63072000; includeSubDomains; preload |
| X-Content-Type-Options | IMPLEMENTED | nosniff |
| Referrer-Policy | IMPLEMENTED | no-referrer |
| Permissions-Policy | IMPLEMENTED | camera/mic self; geo off |
| X-Frame-Options | IMPLEMENTED | DENY |
| COOP / CORP | IMPLEMENTED | same-origin / same-site |
| Deployed HTTPS enforcement | NOT VERIFIED | Requires live origin |

## Storage / privacy

| Surface | Status |
| ------- | ------ |
| Outbox ciphertext-only helpers | IMPLEMENTED (unit) |
| Password reset debug_token UI | IMPLEMENTED — hidden when `NODE_ENV=production` |
| Bearer in localStorage | PARTIAL residual — migration to HttpOnly cookies DEFERRED |
| XSS / unsafe HTML | PARTIAL — react escaping; no dang.HTML audit farm |
| Source maps in prod CDN | NOT VERIFIED |

## Findings

| ID | Severity | Description | Status |
| -- | -------- | ----------- | ------ |
| WEB-SEC-01 | P2 | Bearer tokens in web storage (not HttpOnly cookies) | Open / risk-accepted historically |
| WEB-SEC-02 | P2 | Deployed header/TLS chain NOT VERIFIED | Open |
| WEB-SEC-03 | P3 | Browser XSS matrix NOT VERIFIED | Open |

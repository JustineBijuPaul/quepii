# Modules 16–20 — Social Links, Presence, Notifications, Calling, Privacy

**Updated:** 2026-10-01

## Module 16 — Social link sharing

**Architecture:** URLs travel inside E2EE message ciphertext. Clients decrypt, then parse/render locally.

- `packages/shared/src/links.ts` — `SocialLinkProvider`, `parseSocialLink`, private-host blocking
- `POST /v1/link-preview` — **local_only** normalize/detect; **no remote HTML fetch** (avoids SSRF + partner-URL leakage to Quepii servers / third parties)
- Web: `SafeLinkCard` renders safe metadata only (no remote HTML/SVG)

**Privacy:** Opening a shared URL in the browser may contact the third-party host (user-initiated). Quepii does not auto-fetch OG metadata.

## Module 17 — Presence & typing

- Redis keys: `presence:device:{user}:{device}` (TTL 90s), `presence:user:{user}`, `typing:{user}` (TTL 6s)
- WS: `presence.update`, `typing.start` / `typing.stop`, `ping` refresh
- Aggregate multi-device: `in_call` > `online` > `away` > `offline`
- Authorization: partner of active connection only; respects `privacy_settings.online_status` / `typing_indicators`
- Rate limit: ≤8 typing events / 2s per user
- Payload to partner: `{ state }` only — no IP, device list, or timestamps

## Module 18 — Notifications

- `POST/DELETE /v1/notifications/devices` — token bound to authenticated device
- Dispatch via `notifyUserDevices` → Redis `push:outbox` (provider adapters plug in later)
- Payload: `{ type, conversation_id?, message_id?, call_id?, title?, body? }` — **never message plaintext**
- Privacy modes: `full` | `generic` | `hidden` (body still never includes message text; hidden omits title/body)
- Skip push when device has live WS connection
- Tokens revoked on device revoke paths (existing devices module) + explicit DELETE

## Module 19 — Audio/video calling

- `POST /v1/calls`, signaling via REST + WS `call.signal`
- Couple authorization required; stranger signaling → `CALL_NOT_AUTHORIZED` / 403
- Media: WebRTC client-side; server is signaling only
- `GET /v1/calls/turn-credentials` — short-lived TURN (HMAC or static username via env); secrets never in client source
- Call history metadata only (`call_type`, `status`, timestamps, `end_reason`)
- Stale ringing → missed after 60s (`expireStaleCalls`)

**Env:** `STUN_URLS`, `TURN_URLS`, `TURN_USERNAME?`, `TURN_CREDENTIAL?`

## Module 20 — Privacy & app lock

- DB: `security_settings.auto_lock_timeout_seconds` (0/30/60/300/900), `lock_on_background`
- Web: `PrivacyShield` + sessionStorage lock config; WebAuthn when available; local PIN fallback
- Mobile: SecureStore PIN + AppState lock modal; FLAG_SECURE / CallKit / LocalAuthentication documented as native follow-ups
- App lock ≠ logout ≠ device revoke ≠ E2EE session end
- Screenshot / screen-recording prevention is **not absolute** on any platform

## Trust boundary

```text
Client owns plaintext + private keys
Backend: authz, ciphertext routing, ephemeral presence, signaling, minimal push metadata
```

## Tests

- Unit: `packages/shared` link parsing
- Security: `apps/api/tests/security/modules-16-20.test.ts`
- Sentinel: `QUEPII_PRIVATE_SENTINEL_16_20_12345` must not appear in push outbox

## Remaining limitations

- Production FCM/APNs/Web Push adapters not wired (outbox sink ready)
- Full WebRTC media path UI (ICE/renegotiation) is thin on web; signaling + TURN credentials complete
- Native biometrics / FLAG_SECURE / CallKit require additional native modules
- Face-down privacy not claimed (unreliable across devices)

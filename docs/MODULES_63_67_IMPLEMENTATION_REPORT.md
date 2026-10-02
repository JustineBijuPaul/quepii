# Modules 63–67 Implementation Report

**Date:** 2026-10-02  
**Branch context:** `dev` (uncommitted work)

## Summary

Modules 63–67 provide web media/voice UX, web privacy/session-end UX, realtime client hardening, push provider adapters with idempotent delivery, and **real WebRTC calling on both web and mobile** (react-native-webrtc) over existing signaling/TURN APIs. Live multi-device call E2E and credentialed FCM/APNs delivery remain NOT VERIFIED without hardware/credentials.

## Module matrix

| Module | Implementation | Security | Integration | Unit | Integration Tests | E2E | Mobile | Web | Performance | Final |
| ------ | -------------- | -------- | ----------- | ---- | ----------------- | --- | ------ | --- | ----------- | ----- |
| 63 Media/Voice | PASS | PASS | PASS | PASS | PARTIAL | NOT VERIFIED | PARTIAL | PASS | NOT VERIFIED | PARTIAL |
| 64 Privacy/Security | PASS | PASS | PASS | PARTIAL | NOT VERIFIED | NOT VERIFIED | N/A | PASS | N/A | PARTIAL |
| 65 Realtime | PASS | PASS | PASS | PASS | PARTIAL | NOT VERIFIED | PASS | PASS | NOT VERIFIED | PARTIAL |
| 66 Push adapters | PASS | PASS | PARTIAL | PASS | NOT VERIFIED | NOT VERIFIED | PARTIAL | N/A | NOT VERIFIED | PARTIAL |
| 67 WebRTC | PASS | PARTIAL | PARTIAL | PASS | NOT VERIFIED | NOT VERIFIED | PASS | PASS | NOT VERIFIED | PARTIAL |

**Overall:** PARTIAL — unit/typecheck evidence; cross-device call + live push E2E not claimed PASS.

## 1. Existing implementation discovered

- Encrypt-before-upload media + outbox (web/mobile)
- PrivacyShield, CSP, SafeLinkCard, devices revoke
- Authenticated WS hub, Redis fanout, event_id envelopes, presence/typing TTL
- Push Redis outbox (previously stub drain)
- Call create/signal/end + TURN credential APIs

## 2. Implementation completed

- **63:** validate/magic bytes, drag-drop, MediaViewer decrypt, VoiceRecorder preview, upload cancel/progress
- **64:** SessionEnded screen, settings storage/devices guidance
- **65:** ws-lifecycle helpers, jittered reconnect, mobile+web ping
- **66:** FCM/APNs/Expo/WebPush adapters, retry/DLQ, invalid token revoke, **event_id dedupe**
- **67:** Web `RTCPeerConnection` + CallOverlay timer/pagehide cleanup; **mobile `react-native-webrtc` controller + CallOverlay** wired to chat

## 3. Broken features fixed

- Call UI was signaling-only (no peer connection)
- Push outbox lacked deliverable token + idempotency
- Mobile had no call path / WS ping for presence TTL

## 4. Files changed (primary)

- `apps/web/src/lib/{media,media-validate,webrtc-call,call-state,ws-lifecycle}*`
- `apps/web/src/components/{MediaViewer,VoiceRecorder,CallOverlay,SessionEnded}*`
- `apps/web/src/app/{chat,auth,settings}/*`
- `apps/mobile/src/lib/{webrtc-call,call-state}*` + `CallOverlay` + `app/chat.tsx` + `app.json` + `react-native-webrtc`
- `apps/worker/src/{push-adapters,main}.ts`
- `apps/api/src/modules/notifications/service.ts`
- `docs/MODULE_63…67*.md`, this report

## 5. API/database changes

None required. Reuse `/v1/media/*`, `/v1/calls/*`, notification routes.

## 6–9. Realtime / push / WebRTC / security

- Realtime: client lifecycle + heartbeat
- Push: adapters + `push:dedupe:{event_id}` SET NX 24h
- WebRTC: DTLS/SRTP transport; **not claimed** as Quepii application-layer media E2EE
- No plaintext in push/logs; TURN secrets stay server-side (short-lived creds)

## 10–11. Tests

| Suite | Result |
|-------|--------|
| `@quepii/mobile` unit | **22 pass** |
| `@quepii/web` unit | **28 pass** |
| `@quepii/worker` unit | **6 pass** |
| typecheck web/mobile/worker | **pass** |
| Live FCM/APNs/WebRTC two-device E2E | **NOT VERIFIED** |

## 12–14. Cross-platform / perf / infra

- Mobile WebRTC requires **dev/production native build** (not Expo Go)
- Cross-device call matrix NOT VERIFIED this session
- Perf/load NOT VERIFIED
- **Deps:** `FCM_SERVER_KEY`, `APNS_*`, `WEB_PUSH_GATEWAY_URL`, `STUN_URLS`/`TURN_*`, coturn

## 15–16. Remaining gaps / blockers

1. Hardware E2E web↔android↔ios calls  
2. Credentialed provider send verification  
3. Application-layer call E2EE if product requires beyond DTLS  
4. Expo Go incompatible with react-native-webrtc  

## 17. Exact final status

| Module | Final |
|--------|-------|
| 63 | PARTIAL |
| 64 | PARTIAL |
| 65 | PARTIAL |
| 66 | PARTIAL |
| 67 | PARTIAL |

Do not mark Definition of Done PASS without live multi-device and provider evidence.

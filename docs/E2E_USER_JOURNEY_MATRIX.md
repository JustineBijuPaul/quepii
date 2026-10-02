# E2E User Journey Matrix (Module 93)

Evidence classes: **API** = `pnpm test:e2e` · **UNIT** = client unit · **MANUAL** · **NOT VERIFIED**

| Journey | Web | Android | iOS | Cross-platform | Status |
| ------- | --- | ------- | --- | -------------- | ------ |
| Registration | API | API (same backend) | API | NOT VERIFIED UI | PARTIAL |
| Login / wrong password | API | API | API | NOT VERIFIED UI | PARTIAL |
| Password forgot/reset reject | API | API | API | NOT VERIFIED UI | PARTIAL |
| Couple connection | API | API | API | NOT VERIFIED UI | PARTIAL |
| Invite cancel / malformed | API | API | API | NOT VERIFIED | PARTIAL |
| Encrypted messaging + sync | API | API | API | NOT VERIFIED UI | PARTIAL |
| Message idempotency | API | API | API | — | IMPLEMENTED (API) |
| Media upload-session | API | API | API | NOT VERIFIED full upload UI | PARTIAL |
| Device revoke | API | API | API | NOT VERIFIED push revoke UX | PARTIAL |
| Logout | API | API | API | NOT VERIFIED | PARTIAL |
| Offline outbox | UNIT (web/mobile) | UNIT | UNIT | NOT VERIFIED device | PARTIAL |
| Voice record/play | UNIT/code | PARTIAL | NOT VERIFIED | NOT VERIFIED | PARTIAL |
| Push delivery | PARTIAL (adapters) | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED |
| Calling / WebRTC media | Signaling code | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED |
| App lock / privacy | UNIT + code | PARTIAL | NOT VERIFIED | — | PARTIAL |
| Recovery (session) | code | code | NOT VERIFIED | — | PARTIAL |

## Evidence (2026-10-02)

```text
pnpm test:e2e → 9/9 pass (modules-86 + modules-93 journeys)
```

## Missing evidence

- Physical Android/iOS UI automation  
- Cross-device WebRTC media path  
- Live FCM/APNs delivery  
- Offline→flush on real devices  

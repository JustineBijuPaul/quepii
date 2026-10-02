# Module 55 — Mobile Notifications

**Status:** IMPLEMENTED (registration, privacy, deep links) / PARTIAL (FCM/APNs worker adapters)  
**Updated:** 2026-10-02

## Audit findings

Backend push worker + device token APIs existed. Mobile never registered tokens or handled taps.

## Implementation

- `expo-notifications` permission + Expo push token → `POST /devices/:id/push-token`
- Privacy copy from `notification-privacy.ts` (`FULL` / `GENERIC` / `OFF` → generic titles only)
- Foreground suppression when already on `/chat`
- Dedup by `event_id` / `message_id`
- Logout: `revokePushToken` + clear prefs
- Deep links → chat / connect / call / security
- Settings: notification privacy + permission status
- Auth `registerPushAfterAuth` after session restore

## Payloads

Never include message plaintext. Types: `NEW_MESSAGE`, `NEW_REACTION`, `NEW_CALL`, `SNAP_RECEIVED`, `CONNECTION_EVENT`, `SECURITY_EVENT`.

## Remaining

- Production FCM/APNs delivery adapters (worker currently stub-capable).
- Device E2E against real push providers.

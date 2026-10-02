# Module 67 — WebRTC Calling

**Status:** PARTIAL (real WebRTC on web + mobile; cross-device E2E NOT VERIFIED)  
**Updated:** 2026-10-02

## Purpose

Real audio/video calls via WebRTC + existing signaling/TURN APIs.

## Audit findings

Server call create/signal/end/TURN existed; clients had stub UI only (no RTCPeerConnection).

## Implementation

- Pure call state machine (web + mobile)
- Web `webrtc-call.ts` — RTCPeerConnection, getUserMedia, offer/answer/ICE, mute/camera, ring timeout, pagehide cleanup, call timer
- Mobile `react-native-webrtc` controller + CallOverlay (requires native build, not Expo Go)
- Wired into web + mobile chat via WS `call.signal`

## Security boundary

- Signaling authorized server-side (partner only)
- TURN credentials short-lived
- Media uses WebRTC DTLS/SRTP — **not claimed as Quepii application-layer E2EE beyond transport**
- No SDP/ICE/TURN secrets shown in UI; no call recording

## Remaining

- Browser↔mobile hardware E2E matrix
- ICE restart polish under severe packet loss
- Application-layer media E2EE if product requires it beyond DTLS

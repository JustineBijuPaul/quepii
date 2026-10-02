# Module 67 — WebRTC Calling

**Status:** PARTIAL (real RTCPeerConnection on web; cross-device E2E NOT VERIFIED)  
**Updated:** 2026-10-02

## Purpose

Real audio/video calls via WebRTC + existing signaling/TURN APIs.

## Audit findings

Server call create/signal/end/TURN existed; clients had stub UI only (no RTCPeerConnection).

## Implementation

- Pure call state machine: `call-state.ts`
- `webrtc-call.ts` — RTCPeerConnection, getUserMedia, offer/answer/ICE via API, mute/camera, 60s ring timeout, track cleanup
- `CallOverlay` — incoming accept/decline, mute/camera/end, local/remote video
- Wired into web chat WS `call.signal`

## Security boundary

- Signaling authorized server-side (partner only)
- TURN credentials short-lived
- Media uses WebRTC DTLS/SRTP — **not claimed as Quepii application-layer E2EE beyond transport**
- No SDP/ICE/TURN secrets shown in UI; no call recording

## Remaining

- Mobile native WebRTC client
- Browser↔mobile E2E matrix
- ICE restart polish under severe packet loss

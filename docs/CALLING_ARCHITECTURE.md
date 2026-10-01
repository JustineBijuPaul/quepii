# Calling Architecture

## Signaling

Authenticated REST + WebSocket `call.signal` for offer/answer/ICE/end/reject.  
Server verifies active couple connection before any signal fan-out.

## Media

WebRTC (DTLS-SRTP) between clients. Quepii backend does not decrypt media.

## TURN

`GET /v1/calls/turn-credentials` returns short-lived credentials derived from server-side `TURN_CREDENTIAL`. Permanent secrets are never committed to client apps.

## History

Metadata only: call id, type, status, timestamps, end reason. No media retention.

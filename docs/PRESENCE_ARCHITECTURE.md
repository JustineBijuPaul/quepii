# Presence Architecture

## Storage

Ephemeral Redis only (no historical presence table):

| Key | TTL | Purpose |
| --- | --- | --- |
| `presence:device:{userId}:{deviceId}` | 90s | Per-device state |
| `presence:user:{userId}` | 90s | Aggregate |
| `typing:{userId}` | 6s | Typing flag |

## Authorization

Only the active connected partner may observe presence/typing. Server validates connection membership; clients cannot subscribe by forging IDs.

## Multi-device

User remains online while any device is online/`in_call`. Disconnect of one device recalculates aggregate.

## Privacy settings

`online_status` / `typing_indicators` gate emission. Partner receives `{ state }` only.

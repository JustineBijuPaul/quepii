# Module 49 — Mobile Couple Connection

**Status:** IMPLEMENTED  
**Updated:** 2026-10-02

## Architecture

Screen: `app/connect.tsx`  
APIs: `createInvite`, `redeemInvite`, `getConnection`, `disconnect` (via logout cleanup path)  
Deep links: `app/_layout.tsx` + `parseSafeDeepLink` → pending token → `/connect`

## States

`loading | NO_PARTNER | INVITE_CREATED | ACCEPTING | CONNECTED | ERROR`

One-partner invariant enforced by backend; client surfaces server errors.

## QR / share

- QR payload: `{ v:1, type:"quepii.connection.invite", token }` (no private keys)
- Copy link + system Share
- Redeem accepts plain token or JSON

## Tests

Manual journey + unit coverage for deep-link parser in `@quepii/shared`.

## Limitations

- In-app QR camera scanner deferred (QR generate + paste/redeem + deep link covered).
- Disconnect confirmation UI not a separate modal (sign-out clears local state; server disconnect via existing API when product UI expands).

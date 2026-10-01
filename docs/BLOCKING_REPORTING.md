# Blocking & Reporting

## Blocking vs disconnect

| Action | Connection | Durable prevent re-contact | Channels |
|--------|------------|----------------------------|----------|
| Disconnect | ended | no | stops active couple |
| Block | ended if active | yes (`blocks` row) | messages/calls/presence/invites denied |

Unblock does **not** restore the couple — a new invite is required.

Blocking cannot erase plaintext already on the partner device.

## Reporting

- Categories: HARASSMENT, SPAM, IMPERSONATION, SECURITY, OTHER
- Target = current/former partner only
- No automatic E2EE plaintext upload; optional user `details` text + opaque ids

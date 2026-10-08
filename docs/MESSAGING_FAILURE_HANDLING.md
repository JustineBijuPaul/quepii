# Messaging failure handling

User-visible copy comes from `userFacingMessage` / `messageSendCopy`. Raw stack traces are not rendered in the composer.

| Condition | Behavior |
|---|---|
| Offline | Outbox stays queued. Bubble says queued. Flush runs when the browser or NetInfo reports online. |
| 401 | Flush pauses (`paused_auth`). UI asks the user to sign in again. |
| 403 / validation | Permanent FAILED after classification. Try again requeues. |
| 429 / 5xx / network | RETRY_WAIT with backoff, then FAILED at 8 attempts. |
| Socket drop | "Connection lost. Reconnecting…" then sync + flush. |
| Decrypt failure | Row stays. Copy: "Unable to decrypt securely". |
| Own message without a local copy | "Sent from this browser/phone…" |
| Read receipts off | Server stores and emits delivered, not read. |

Not covered by an automated case in this change: database restart, Redis restart, and a live revoked-device drill.

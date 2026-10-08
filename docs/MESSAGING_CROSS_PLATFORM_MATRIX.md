# Messaging cross-platform matrix

| Path | Text send | Decrypt | Receipts | Offline outbox | Voice / media | Verified this pass |
|---|---|---|---|---|---|---|
| Web → Web | Code path exists | Code path exists | Code updated | IndexedDB | Encrypted upload | Unit tests only |
| Web → Android | Used in production earlier | Requires the APK that contains the session recovery | Needs this APK for ticks | SecureStore | Same pipeline | Not re-run on a device here |
| Android → Web | UUID message ids required | Web image must include recovery | Web listens for receipt events | Yes | Yes | Not re-run on a device here |
| iOS | No iOS target | — | — | — | — | Not verified |

Web and Android share message id, envelope, ack route, and delivery rank. The UI widgets differ.

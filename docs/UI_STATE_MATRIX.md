# Quepii — UI State Matrix (Modules 91–92)

States that every major surface should support. Status reflects code after Modules 88–92 work.

| Surface | Loading | Empty | Offline | Error/Retry | Success | Auth expired |
| ------- | ------- | ----- | ------- | ----------- | ------- | ------------ |
| Mobile chat | AsyncStateBanner | No messages yet | Offline banner | failed + retry | messages | redirect auth |
| Web chat | AsyncStateView | No messages yet | OfflineBanner | failed + reload | messages | redirect |
| Mobile connect | PARTIAL | no partner copy | NetInfo | error text | invite/QR | redirect |
| Web connect | PARTIAL | — | — | error | invite | redirect |
| Mobile devices | PARTIAL | empty list copy | — | error | list/revoke | redirect |
| Web devices | PARTIAL | empty | — | error | list | redirect |
| Mobile settings | PARTIAL | — | — | — | lock/PIN | — |
| Web settings | PARTIAL | — | — | — | profile/privacy | — |
| Auth (both) | button loading | — | network error | validation | session | n/a |

## Delivery labels (shared)

| Code | Label |
| ---- | ----- |
| sending | Sending |
| queued | Offline · queued |
| retrying | Retrying |
| failed | Failed |
| sent | Sent |
| delivered | Delivered |
| read | Read |

## Security claims (allowed)

- “End-to-end encrypted” / server sees ciphertext only  
- Device revoked / session expired  

## Security claims (forbidden)

- Perfect screenshot protection on all OS versions  
- Server-side message search of plaintext  
- Stronger guarantees than Modules 43–72 architecture  

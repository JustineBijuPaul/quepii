# Component inventory

| Surface | File | Role |
| --- | --- | --- |
| Web chat | `apps/web/src/app/chat/page.tsx` | Header, bubbles, composer, existing encrypt/send |
| Web settings | `apps/web/src/app/settings/page.tsx` | Profile header plus existing privacy controls |
| Shell | `apps/web/src/components/AppShell.tsx` | Nav and theme toggle; chat main is full width |
| Styles | `packages/ui/src/styles.css` | `.qp-chat`, `.qp-bubble`, `.qp-settings` |
| Voice | `apps/web/src/components/VoiceRecorder.tsx` | Compact mic in the composer |
| Android / iOS chat | `apps/mobile/app/chat.tsx` | Same composer pattern in React Native |
| Mobile colors | `apps/mobile/src/theme.ts` | `chatDark`, `chatLight` |

Encryption, the outbox, and session storage were not replaced.

# Screen inventory

| Screen | File | Design status |
| --- | --- | --- |
| Home | `apps/web/src/app/page.tsx` | Uses shared tokens |
| Sign in / register | `apps/web/src/app/auth/page.tsx` | Shared Panel, fields, buttons |
| Forgot password | `apps/web/src/app/auth/forgot/page.tsx` | Same |
| Reset password | `apps/web/src/app/auth/reset/page.tsx` | Same |
| Connect | `apps/web/src/app/connect/page.tsx` | Same shell and panel |
| Invite link | `apps/web/src/app/connect/[token]/page.tsx` | Same |
| Chat | `apps/web/src/app/chat/page.tsx` | Reference layout |
| Devices | `apps/web/src/app/devices/page.tsx` | Shared shell |
| Settings | `apps/web/src/app/settings/page.tsx` | Profile header plus existing controls |
| Android / iOS chat | `apps/mobile/app/chat.tsx` | Dark reference palette in code |
| Android / iOS auth, connect, settings, devices | `apps/mobile/app/*.tsx` | Shared `colors` from `theme.ts` |

There is no separate conversation list. Quepii is one couple, so the chat screen is the inbox.

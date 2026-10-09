# Component library

Shared web controls live in `packages/ui/src/index.tsx` and `packages/ui/src/styles.css`.

| Component | Behavior |
| --- | --- |
| `Button` | Primary, ghost, and danger. 44px minimum height. Radius from `--qp-radius`. |
| `TextField` | Label plus input. Surface and on-surface tokens. |
| `Panel` | Bordered section, no drop shadow. |
| `BrandMark` | Solid accent block. |
| `.qp-chat` | Conversation header, log, bubbles, composer. |
| `.qp-settings` | Settings title, close, profile block. |

Mobile screens share `apps/mobile/src/theme.ts`. They do not import the web components.

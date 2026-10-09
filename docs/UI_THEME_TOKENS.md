# Theme tokens

Web theme choice stays in `localStorage` key `quepii_theme` (`dark`, `light`, or `system`) and `html[data-theme]`.

Chat-specific variables live on `.qp-chat`:

| Token | Dark | Light |
| --- | --- | --- |
| canvas | `#3f2416` | `#ffffff` |
| bar | `#4a2c1c` | `#ffffff` |
| bubble | `#c4b5a4` | `#d5dde6` |
| bubble text | `#1c140e` | `#1a1d22` |
| icon | `#f7f4ef` | `#111111` |

Global CSS variables `--qp-bg-0`, `--qp-bg-1`, `--qp-ink`, `--qp-accent`, `--qp-surface`, and `--qp-on-surface` now use this palette on every page. The JavaScript export `color.bg0` remains `#0f1419` and `color.accent` remains `#3ecf8e` so the existing token test stays valid. Mobile `colors` in `apps/mobile/src/theme.ts` uses the dark conversation palette.

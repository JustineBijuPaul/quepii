# Quepii — Design System (Module 90)

## Source of truth

| Layer | Location |
| ----- | -------- |
| Shared tokens | `packages/tokens` (`@quepii/tokens`) |
| Web CSS variables | `packages/ui/src/styles.css` (keep sync with tokens) |
| Web components | `packages/ui` — BrandMark, Button, TextField, Panel |
| Mobile theme | `apps/mobile/src/theme.ts` (imports `@quepii/tokens`) |

## Palette

Dark theme only (`color-scheme: dark`). Light mode: **NOT IMPLEMENTED**.

Semantic colors: `accent`, `danger`, `warn`, `success`, `info`, `ink`, `inkMuted`, `surface`, `border`.

## Typography

- Web display: Fraunces  
- Web body: Figtree  
- Mobile: system font stack  

## Copy consistency

`@quepii/tokens` `copy.delivery` and `copy.security` — used by web + mobile chat for delivery/security labels.

## Components inventory

| Component | Web | Mobile |
| --------- | --- | ------ |
| Button | `@quepii/ui` | StyleSheet Pressable |
| TextInput | TextField | TextInput |
| Async empty/loading/error | AsyncStateView | AsyncStateBanner |
| Offline banner | OfflineBanner | AsyncStateBanner offline |
| Message bubble | chat page article | chat FlatList bubble |
| Call controls | CallOverlay | CallOverlay (no video surface) |
| Media viewer | MediaViewer | SnapViewer + open securely |

## Dark mode

Shipped as dark-only. No theme toggle. Avoid white flashes by setting `color-scheme: dark` on `:root`.

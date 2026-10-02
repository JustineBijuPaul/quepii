# Module 90 — Cross-Platform UI Consistency

## Status: PARTIAL

## Design tokens

`packages/tokens` — colors, space, radius, typography, motion, delivery/security copy.

Consumed by:

- Mobile `theme.ts`  
- Web chat delivery/security labels  
- CSS vars in `packages/ui/src/styles.css` (manual sync)

## Dark mode

Dark-only shipped. Light mode NOT IMPLEMENTED.

## Components

Web uses `@quepii/ui`; mobile uses StyleSheet with shared token colors. Not a single component library for RN.

## Responsive

Web chat max-width 960px, flexible height. Breakpoint matrix NOT fully screenshot-tested.

## Known limitations

- No light theme  
- Mobile CallOverlay ≠ web video UI  
- Visual regression suite NOT VERIFIED  

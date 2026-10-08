# Quepii design system

Shared tokens live in `packages/tokens`. Web CSS variables in `packages/ui/src/styles.css` follow the same dark palette, plus a separate light palette on `html[data-theme="light"]`.

Dark is the default. Light is warm paper (`#f4f0e8` background, `#1c1915` text, `#1f7a4d` accent). It is not an inverted dark theme.

Type uses Fraunces for the name and Figtree for UI and messages. Buttons are at least 44px tall. Motion is 140ms and 220ms, and `prefers-reduced-motion` collapses animation.

Android still reads the dark `color` tokens. The light palette is not applied on mobile in this change.

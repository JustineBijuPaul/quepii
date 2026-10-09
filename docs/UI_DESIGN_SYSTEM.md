# Quepii chat design system

Every web screen reads the same CSS variables: warm brown surfaces in dark mode, white surfaces in light mode, taupe or blue-grey fields, and Figtree for titles and body text. Buttons and inputs come from `packages/ui`. The conversation screen follows the supplied mobile references: a compact header, tailed bubbles, and a bottom composer.

Dark canvas is `#3f2416` with taupe bubbles `#c4b5a4`. Light canvas is white with blue-grey bubbles `#d5dde6`. Message text is `#1c140e` or `#1a1d22` so it stays readable. The empty shapes in the reference are not used as text color.

Desktop chat uses the same surfaces and fills the width under the existing navigation. A bubble stops at `min(42rem, 62%)` so a long line does not span the monitor.

Voice, photo, video, and snap controls call the existing encrypt-and-send path. There is no GIF control because the product has no GIF send.

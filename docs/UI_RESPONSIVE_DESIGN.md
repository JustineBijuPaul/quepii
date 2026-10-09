# Responsive design

Breakpoints stay in `packages/ui/src/styles.css`.

- Below 720px the top navigation wraps.
- Chat fills the viewport under that bar. The message list scrolls. The composer stays at the bottom.
- From 900px, bubbles cap at 42rem while the canvas stays full width.
- Settings and auth panels stay narrow (`min(440px, 100%)` or 720px for settings) so fields do not stretch across a desktop monitor.

Safe-area padding is on the web composer. Native safe areas use `react-native-safe-area-context` on mobile.

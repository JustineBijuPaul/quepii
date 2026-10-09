# Accessibility audit — 2026-10-09

Checked in the shared styles and the static chat preview:

- Icon buttons in the chat header have accessible names.
- Focus uses a 2px outline.
- Message text on taupe and blue-grey bubbles is dark (`#1c140e` / `#1a1d22`).
- Presence uses a dot and is also written as text in the chat status line.
- Reduced motion is forced off in CSS.
- Skip link is in the root layout.

Not run: axe, a screen reader pass, keyboard walk of every route, and 200% zoom on a signed-in session. Status: **Partial**.

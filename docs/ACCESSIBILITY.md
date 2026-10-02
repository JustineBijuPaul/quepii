# Quepii — Accessibility

**Title:** Accessibility implementation notes  
**Purpose:** WCAG 2.2 AA–oriented guidance and verified implementation for Module 38.  
**Scope:** Web primary; mobile touch/safe-area notes.  
**Last reviewed:** 2026-10-01  
**Source of truth:** `apps/web`, `packages/ui/src/styles.css`, `packages/ui/src/index.tsx`  
**Implementation status:** PARTIAL (Module 96)  
**Known limitations:** Full screen-reader matrix (NVDA/VoiceOver/TalkBack) manual-only; native mobile a11y labels incomplete; Playwright axe optional.

---

## Implemented

| Requirement | Evidence |
| ----------- | -------- |
| Skip link | `layout.tsx` → `.qp-skip-link` → `#main` |
| Visible focus | `:focus-visible` in `@quepii/ui` styles |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` |
| Form labels | `TextField` optional `label` wired on auth/chat |
| Auth alerts | `role="alert"` on failures |
| Chat semantics | `main#main`, `role="log"`, message `<article>`, `<time>` |
| Presence announcements | `aria-live="polite"` (presence/typing; not message plaintext) |
| Compose form | `aria-label="Compose message"` + Message label |

---

## Keyboard

Interactive controls use native `<button>` / `<input>` / `<a>` from the design system. Modals/shields should trap focus when expanded (PrivacyShield unlock dialog — verify on each change). Escape handling for overlays is PARTIAL.

---

## Chat a11y

Message list is a live log for additions. Labels describe structure (timestamp) without forcing announcement of private body content to ambient listeners. Decrypt errors use `role="alert"`.

While app-locked, PrivacyShield must prevent focus into message plaintext.

---

## Color / touch / scaling

Accent focus ring and danger text use theme tokens. Touch targets on primary actions should remain ≥44px CSS where possible. Large font scaling: panel layouts are fluid; chat composer may need further wrap tests.

---

## Testing

| Type | Status |
| ---- | ------ |
| Automated static self-test | `pnpm a11y:selftest` in CI (Module 96) |
| Automated axe/Playwright | Optional `e2e/web/tests/a11y-smoke.spec.ts` — not mandatory CI |
| Keyboard smoke (auth/chat/settings) | Manual — skip link + tab order verified in code |
| Screen reader | Manual follow-up |
| Reduced motion | CSS present |

---

## Residual gaps

* Full modal focus trap audit across all dialogs  
* Call control accessible names on mobile  
* Contrast audit in both light/dark if a light theme is added later  
* Automated a11y gate in CI

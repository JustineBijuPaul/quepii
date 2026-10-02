# Module 96 — Accessibility Completion

## Status: PARTIAL

## Automated

```bash
pnpm a11y:selftest  # A11Y_SELFTEST_OK
```

Checks: focus-visible, reduced-motion, skip-link, `#main`, chat log, 44px inputs, auth alerts.

CI: `a11y:selftest` job step.

Optional Playwright: `e2e/web/tests/a11y-smoke.spec.ts` (not mandatory CI).

## Manual

| Check | Status |
| ----- | ------ |
| VoiceOver | NOT VERIFIED |
| TalkBack | NOT VERIFIED |
| NVDA/JAWS | NOT VERIFIED |
| PrivacyShield focus trap | PARTIAL / NOT VERIFIED |
| Dynamic type overflow | NOT VERIFIED |

## Remaining risks

Screen-reader matrix and modal traps need human verification.

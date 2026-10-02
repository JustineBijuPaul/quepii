# Web browser E2E (Playwright)

API journey coverage lives in `apps/api/tests/e2e/` and runs in CI.

Browser Playwright suite is optional for local/staging:

```bash
pnpm --filter @quepii/web build
pnpm --filter @quepii/web start &
npx --yes playwright@1.49.0 install chromium
npx --yes playwright@1.49.0 test -c e2e/web/playwright.config.ts
```

Rules:

- Never assert message plaintext in screenshots/traces
- Use synthetic users only
- Disable trace upload containing chat content in CI artifacts

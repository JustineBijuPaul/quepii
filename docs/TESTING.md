# Testing

```bash
pnpm --filter @quepii/crypto test
pnpm --filter @quepii/api test:integration
pnpm --filter @quepii/api test:security
pnpm typecheck
```

Security regression focus:

- auth bypass / IDOR
- invite replay & invalid tokens
- refresh reuse
- one-partner concurrency
- ciphertext-only responses
- device revocation

Crypto focus: seal/media AEAD tamper; libsignal suite after OD-001.

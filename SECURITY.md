# Security Policy — Quepii

## Principles

1. Private content is end-to-end encrypted on trusted endpoints.
2. The backend must not require plaintext messages, media, call AV, or private keys.
3. Authorization fails closed.
4. Encryption failures never fall back to plaintext.
5. Account ≠ Device ≠ Session ≠ Cryptographic identity.

## Reporting

Report vulnerabilities privately to the maintainers. Do not open public issues that include exploit details for unpatched flaws.

## Prohibited shortcuts

- Temporary plaintext messaging / media
- Private key upload
- Disabling TLS validation
- Custom cryptographic protocols
- Admin “conversation viewers”

## Implementation tracking

- `docs/SECURITY_IMPLEMENTATION_MATRIX.md`
- `docs/THREAT_IMPLEMENTATION_MATRIX.md`
- `docs/CRYPTOGRAPHY_SPEC.md`

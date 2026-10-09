# Production Release Checklist (Modules 98–100)

**Readiness classification (current):** NOT READY for public launch. Controlled beta only. See `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`. The checkboxes below record the 2026-10-02 local run, not a 2026-10-09 re-run.

## Must pass before unqualified READY

- [x] Security suite green (`pnpm test:security`) — **71/71** local 2026-10-02
- [x] E2E API journeys — **9/9**
- [x] Contract tests — **6/6**
- [x] Regression modules 98–100 API — **2/2**
- [x] Crypto interop / unit — **14/14**
- [x] Web production build — PASS
- [x] Web unit — **29/29**
- [x] A11y selftest — PASS
- [ ] Deployed HTTPS + security headers on real origin — **NOT VERIFIED**
- [ ] OCI resources created / private networking verified — **NOT VERIFIED**
- [ ] Vault production workload auth — **NOT VERIFIED**
- [ ] Production backups + restore drill on managed DB — **NOT VERIFIED** (local RESTORE historically OK)
- [ ] FCM/APNs/Web Push live delivery — **NOT VERIFIED**
- [ ] WebRTC media exchange matrix — **NOT VERIFIED**
- [ ] Android / iOS device acceptance — **NOT VERIFIED**
- [ ] Browser compatibility matrix — **NOT VERIFIED**
- [ ] Branch protection enforced in GitHub org — **NOT VERIFIED**
- [ ] Gate 1 Double Ratchet — **BLOCKED** (explicit)

## Release operator steps

1. Confirm unique production secrets (no defaults).
2. `SECRETS_PROVIDER` / Vault path validated.
3. Terraform apply with intended `enable_*` flags; capture outputs.
4. Deploy API/worker/web; run `pnpm smoke:full` against staging.
5. Confirm CSP/HSTS on public web origin.
6. Confirm push provider credentials + sample delivery (privacy-safe payload).
7. Confirm TURN short-lived credentials + call smoke.
8. Backup + restore drill ticket attached.
9. Sign risk acceptance for any remaining PARTIAL/BLOCKED items.

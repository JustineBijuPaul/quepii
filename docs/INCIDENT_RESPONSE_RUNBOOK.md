# Quepii — Incident Response Runbook

**Title:** Security & availability incident response  
**Purpose:** Detection → containment → eradication → recovery → communication → postmortem.  
**Scope:** Module 41 production operations.  
**Last reviewed:** 2026-10-01  
**Source of truth:** this document + `ADMIN_OPERATIONS.md` + `DISASTER_RECOVERY_RUNBOOK.md`  
**Implementation status:** NEEDS_PERFECTION (process documented; on-call tooling NOT VERIFIED in live OCI)  
**Known limitations:** No 24/7 SOC assumed; paging system is operator-owned.

---

## Severity

| Sev | Impact | Response time (target) | Escalation | Communication |
| --- | ------ | ---------------------- | ---------- | ------------- |
| **P0** | Active account takeover, plaintext E2EE leak, widespread auth bypass, ransomware, live secret exposure | Immediate (≤15 min acknowledge) | Eng lead + security owner | Status page; no private content |
| **P1** | Partial authz failure, admin compromise suspicion, DB unavailable, backup failure, couple-isolation bug | ≤1 hour | Eng lead | Affected-user notice if needed |
| **P2** | Degraded performance, single-region storage issues, elevated 5xx, queue backlog | ≤4 hours | On-call | Internal |
| **P3** | Hardening gaps, non-exploitable CVEs, doc drift | Next business day | Backlog | None |

---

## Common playbooks

### Account compromise

1. **Detect:** security_events (failed login spikes), user report  
2. **Contain:** admin suspend account; revoke devices/sessions (`/v1/admin/...` or user logout-all)  
3. **Eradicate:** force password change when restored; review new devices  
4. **Recover:** restore account after verification  
5. **Communicate:** advise partner re-verify devices  
6. **Postmortem:** within 72h for P0/P1  

### Admin compromise

1. Revoke all `admin_sessions` for actor  
2. Disable admin account (`status=disabled`)  
3. Rotate `JWT_ACCESS_SECRET` only if user tokens also suspect; prefer admin-specific secret rotation when split  
4. Audit `audit_events` for privileged actions  
5. Re-bootstrap via controlled out-of-band process  

### Credential / secret leak

1. Rotate leaked secret immediately (DB, JWT, S3, TURN, push, OCI)  
2. Revoke sessions / signed URLs as applicable  
3. Scan git history / CI logs  
4. Invalidate bootstrap admin password if exposed  

### Suspected E2EE implementation issue

1. Do **not** add server-side decryption “to investigate”  
2. Freeze suspect clients via force update / feature flag if available  
3. Collect client diagnostics (user-authorized)  
4. Preserve ciphertext samples + protocol versions  
5. Security owner decides protocol kill-switch  

### Database / storage / OCI compromise

Follow `DISASTER_RECOVERY_RUNBOOK.md`. Prefer immutable backups. Rotate all credentials after restore.

### DDoS / abuse

1. Confirm rate-limit metrics / 429 spikes  
2. Tighten edge (LB/WAF) + auth RL  
3. Enable maintenance mode only if needed (admin step-up)  
4. Preserve evidence in logs (no plaintext)  

### Backup failure

1. Treat as **P1** until alternate backup confirmed  
2. Manual `pnpm backup:pg` if local/staging; production uses managed backups  
3. Do not claim recoverability until restore drill succeeds  

---

## Detection sources

* `/ready` failures  
* `/v1/health/metrics` (WS, push depth, RSS)  
* `security_events` / `audit_events`  
* CI / gitleaks alerts  
* User reports  

Never log message plaintext, private keys, tokens, or passwords during IR.

---

## Postmortem template

```text
Incident ID / severity / timeline
Impact (accounts, availability) — no private content
Root cause
Detection gap
Remediation
Follow-ups with owners/dates
```

# Quepii — UX/UI Completion

**Title:** Product UX completion audit  
**Purpose:** Record verified web/mobile UX state for Module 37.  
**Scope:** Core journeys (auth → connect → chat → media → calls → privacy → settings).  
**Last reviewed:** 2026-10-01  
**Source of truth:** `apps/web/src/app/*`, `apps/mobile/*`, `@quepii/ui`  
**Implementation status:** NEEDS_PERFECTION (web); PARTIAL (mobile native polish)  
**Known limitations:** Mobile CallKit/FLAG_SECURE incomplete; web call media UI thin; full Playwright E2E not yet in CI.

---

## Audit summary

| Area | Status | Evidence |
| ---- | ------ | -------- |
| Auth (register/login) | NEEDS_PERFECTION | `apps/web/src/app/auth/page.tsx` — labeled fields, alerts |
| Profile / me | NEEDS_PERFECTION | settings + `/v1/me` |
| Device registration | NEEDS_PERFECTION | login device bundle + devices page |
| Connection (invite/QR/redeem) | NEEDS_PERFECTION | `connect/page.tsx` |
| Chat E2EE | NEEDS_PERFECTION | `chat/page.tsx` — ciphertext path; decrypt errors surfaced |
| Media / voice / snaps | PARTIAL | API + client paths exist; UX progress states thin |
| Calls | PARTIAL | signaling wired; media controls minimal |
| Privacy / app lock | NEEDS_PERFECTION | `PrivacyShield`, settings PIN |
| Offline / retry | PARTIAL | outbox helpers; not all failure toasts polished |
| Design system | NEEDS_PERFECTION | `@quepii/ui` tokens, Panel, TextField, Button |
| Responsive web | NEEDS_PERFECTION | centered panels; chat width usable on mobile/desktop |
| UI security | NEEDS_PERFECTION | no `dangerouslySetInnerHTML` in web app; React text nodes |

---

## Core journey (web)

```text
/auth → register/login
  → device crypto keys registered
  → /connect invite or redeem
  → /chat encrypt → API ciphertext → decrypt locally
  → /settings privacy lock + devices
```

Encryption indicator copy states server sees ciphertext only when that path is active. Decrypt failure shows “Unable to decrypt securely” rather than false “delivered/read” claims.

---

## Connection UX

Invite token / QR JSON paste, expiration handled by API errors, already-connected and invalid token surface as safe error codes. Couple invariant enforced server-side (cannot form A↔C while A↔B active).

---

## Privacy UX

`PrivacyShield` blurs/locks on visibility loss; unlock via local PIN. Accessibility labels must not expose message content while locked (shield covers chat content).

---

## Error / loading states

Forms use `role="alert"` for auth failures. Chat composer and presence use live regions. Remaining work: richer media upload progress and call reconnect messaging.

---

## Placeholders

Input `placeholder` attributes remain for UX hints only (not mock APIs). No production TODO screens found in primary routes during this pass.

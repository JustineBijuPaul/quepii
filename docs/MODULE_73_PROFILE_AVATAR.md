# Module 73 — Profile & Avatar Management

## Status

| Area | Status |
|------|--------|
| Profile GET/PATCH (`/v1/me`, `/v1/me/profile`) | **IMPLEMENTED** |
| Own-profile authorization | **IMPLEMENTED** |
| Avatar upload (encrypted, private storage) | **IMPLEMENTED** |
| Avatar replace/cleanup | **IMPLEMENTED** |
| Partner avatar download authz | **IMPLEMENTED** |
| Web profile UI (settings) | **IMPLEMENTED** |
| Mobile edit-profile + avatar picker | **IMPLEMENTED** |
| Partner avatar decrypt/render in chat | **PARTIAL** (key stays on uploader device; E2EE tip sync deferred) |
| OD-005 public avatars | **Rejected** — private ciphertext only |

## Privacy classification

| Field | Visibility |
|-------|------------|
| `display_name` | Partner (via connection payload) |
| `username` | Partner / self |
| `profile_photo.media_id` | Partner + self (ciphertext download authorized) |
| Avatar media key/nonce | Client-only (local storage / SecureStore) |
| Email | Self only (not in public DTO) |

## Avatar flow

```text
Client validates image
→ encrypt locally (encryptMedia)
→ POST /v1/me/avatar/upload-session
→ PUT /v1/me/avatar/:id/content (ciphertext)
→ POST /v1/me/avatar/complete (hash verify + set profile_media_id)
→ previous avatar soft-deleted + object cleaned
```

No public object URLs. No connection required to upload (pre-connect).

## Evidence

- `database/migrations/005_modules_73_avatar.sql`
- `apps/api/src/modules/users/routes.ts`, `media/service.ts`
- `apps/web/src/app/settings/page.tsx`, `apps/web/src/lib/avatar.ts`
- `apps/mobile/app/edit-profile.tsx`
- `apps/api/tests/security/modules-73-77.test.ts`

/**
 * Module 46 — Local storage inventory (web).
 * Classification: PUBLIC | NORMAL | SENSITIVE | ENCRYPTED | SECRET | EPHEMERAL
 */

export type Sensitivity =
  | "PUBLIC"
  | "NORMAL"
  | "SENSITIVE"
  | "ENCRYPTED"
  | "SECRET"
  | "EPHEMERAL";

export type StorageInventoryItem = {
  id: string;
  data: string;
  location: string;
  sensitivity: Sensitivity;
  encryption: string;
  retention: string;
  owner: string;
  deletionTrigger: string;
};

export const WEB_STORAGE_INVENTORY: StorageInventoryItem[] = [
  {
    id: "access_token",
    data: "JWT access token",
    location: "sessionStorage (quepii.session)",
    sensitivity: "SECRET",
    encryption: "TLS in transit; browser session isolation",
    retention: "Tab session",
    owner: "auth",
    deletionTrigger: "logout / clearSession / tab close",
  },
  {
    id: "refresh_token",
    data: "Refresh token",
    location: "sessionStorage",
    sensitivity: "SECRET",
    encryption: "Browser session isolation",
    retention: "Tab session",
    owner: "auth",
    deletionTrigger: "logout / clearLocalClientState",
  },
  {
    id: "device_keys",
    data: "Identity + prekey private material",
    location: "IndexedDB quepii-crypto-v1",
    sensitivity: "SECRET",
    encryption: "Origin isolation; not wrapped by WebAuthn yet (OD-003)",
    retention: "Until logout / device wipe",
    owner: "keystore",
    deletionTrigger: "wipeDeviceKeys / clearLocalClientState",
  },
  {
    id: "e2ee_sessions",
    data: "Serialized ratchet session records",
    location: "IndexedDB quepii-sessions-v1",
    sensitivity: "SECRET",
    encryption: "Opaque bytes in origin IDB",
    retention: "Until logout / session invalidate",
    owner: "session-store",
    deletionTrigger: "wipeSessionStore / wipeDeviceKeys",
  },
  {
    id: "outbox",
    data: "Encrypted message envelopes (ciphertext only)",
    location: "IndexedDB quepii-offline-v2",
    sensitivity: "ENCRYPTED",
    encryption: "Client E2EE ciphertext at rest",
    retention: "Until flush success or logout",
    owner: "offline-queue",
    deletionTrigger: "successful flush / clearOutbox / logout",
  },
  {
    id: "sync_cursors",
    data: "Opaque pagination cursors",
    location: "IndexedDB quepii-sync-v1",
    sensitivity: "SENSITIVE",
    encryption: "Origin isolation",
    retention: "Until logout",
    owner: "sync-state",
    deletionTrigger: "clearSyncState / logout",
  },
  {
    id: "ui_plaintext",
    data: "Decrypted message bodies for display",
    location: "React in-memory state only",
    sensitivity: "EPHEMERAL",
    encryption: "RAM only — never written to IDB/localStorage",
    retention: "Component lifetime",
    owner: "chat UI",
    deletionTrigger: "navigation / logout / GC",
  },
];

/** Assert outbox rows never carry a plaintext field (security invariant). */
export function assertOutboxCiphertextOnly(row: Record<string, unknown>): void {
  if ("plaintext" in row && row.plaintext != null) {
    throw new Error("STORAGE_INVARIANT: plaintext must not persist in outbox");
  }
  if ("body" in row && row.body != null) {
    throw new Error("STORAGE_INVARIANT: body must not persist in outbox");
  }
}

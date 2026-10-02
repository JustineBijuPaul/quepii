/**
 * Module 59 — Mobile local storage classification inventory.
 * SECRET/CRYPTOGRAPHIC values must use SecureStore (Keychain/Keystore-backed).
 */

export type StorageClass =
  | "PUBLIC"
  | "NON_SENSITIVE"
  | "SENSITIVE"
  | "SECRET"
  | "CRYPTOGRAPHIC";

export type StorageEntry = {
  key: string;
  backend: "secure-store" | "memory" | "none";
  classification: StorageClass;
  notes: string;
};

export const MOBILE_STORAGE_INVENTORY: StorageEntry[] = [
  {
    key: "quepii.session.access",
    backend: "secure-store",
    classification: "SECRET",
    notes: "Access JWT; never log or put in URLs",
  },
  {
    key: "quepii.session.refresh",
    backend: "secure-store",
    classification: "SECRET",
    notes: "Refresh token",
  },
  {
    key: "quepii.device.id",
    backend: "secure-store",
    classification: "SENSITIVE",
    notes: "App-generated device UUID",
  },
  {
    key: "quepii.identity.private",
    backend: "secure-store",
    classification: "CRYPTOGRAPHIC",
    notes: "E2EE identity private key",
  },
  {
    key: "quepii.spk.private",
    backend: "secure-store",
    classification: "CRYPTOGRAPHIC",
    notes: "Signed prekey private",
  },
  {
    key: "quepii.otp.private",
    backend: "secure-store",
    classification: "CRYPTOGRAPHIC",
    notes: "OTPK private material",
  },
  {
    key: "quepii.device.public_bundle",
    backend: "secure-store",
    classification: "SENSITIVE",
    notes: "Public device key bundle cache",
  },
  {
    key: "quepii.pending.invite_token",
    backend: "secure-store",
    classification: "SENSITIVE",
    notes: "Pending connection invite",
  },
  {
    key: "quepii_app_lock_pin_hash",
    backend: "secure-store",
    classification: "SECRET",
    notes: "PIN hash only — never raw PIN",
  },
  {
    key: "quepii_app_lock_cfg",
    backend: "secure-store",
    classification: "SENSITIVE",
    notes: "Lock preferences",
  },
  {
    key: "E2EE session store",
    backend: "secure-store",
    classification: "CRYPTOGRAPHIC",
    notes: "SecureSessionStore ratchet state",
  },
  {
    key: "outbox ciphertext",
    backend: "secure-store",
    classification: "SENSITIVE",
    notes: "Encrypted envelopes only — no plaintext",
  },
];

/** Fail if any SECRET/CRYPTOGRAPHIC entry is not on secure-store. */
export function auditStorageInventory(entries = MOBILE_STORAGE_INVENTORY): string[] {
  const failures: string[] = [];
  for (const e of entries) {
    if (
      (e.classification === "SECRET" || e.classification === "CRYPTOGRAPHIC") &&
      e.backend !== "secure-store"
    ) {
      failures.push(`${e.key} is ${e.classification} but backend=${e.backend}`);
    }
  }
  return failures;
}

/**
 * Crypto protocol version registry (Modules 70–71).
 *
 * Single source of truth — do not scatter version strings.
 *
 * Module 70 (Double Ratchet / full DH ratchet): BLOCKED pending Gate 1
 * (mature libsignal-compatible integration across web + React Native).
 * Current production protocol is v1: X3DH + symmetric-key ratchet (Noble).
 */

export type CryptoProtocolStatus =
  | "CURRENT"
  | "SUPPORTED_LEGACY"
  | "MIGRATION_AVAILABLE"
  | "MIGRATION_IN_PROGRESS"
  | "MIGRATED"
  | "UNSUPPORTED"
  | "CORRUPTED"
  | "RECOVERY_REQUIRED";

export type MigrationStrategy =
  | "none"
  | "reestablish_session"
  | "blocked_pending_gate1";

export interface CryptoProtocolDefinition {
  version: number;
  id: string;
  algorithm_suite: string;
  key_format: string;
  session_format: string;
  message_format: string;
  supported_clients: readonly string[];
  migration_strategy: MigrationStrategy;
  status: CryptoProtocolStatus;
  /** Honest capability flags — never claim DR when only symmetric ratchet is present. */
  capabilities: {
    x3dh: boolean;
    symmetric_ratchet: boolean;
    /** Full Signal Double Ratchet (DH + symmetric). */
    double_ratchet_dh: boolean;
    forward_secrecy_symmetric: boolean;
    post_compromise_security: boolean;
  };
  notes: string;
}

export const CRYPTO_PROTOCOLS: readonly CryptoProtocolDefinition[] = [
  {
    version: 1,
    id: "quepii-x3dh-symmetric-v1",
    algorithm_suite: "X3DH(Ed25519/X25519)+HKDF-SHA256+AES-256-GCM+symmetric-ratchet",
    key_format: "noble-uint8-b64url-json",
    session_format: "quepii-session-record-v1-json",
    message_format: "quepii-header-v1+aes-gcm",
    supported_clients: ["web", "ios", "android"],
    migration_strategy: "none",
    status: "CURRENT",
    capabilities: {
      x3dh: true,
      symmetric_ratchet: true,
      double_ratchet_dh: false,
      forward_secrecy_symmetric: true,
      post_compromise_security: false,
    },
    notes:
      "Production messaging protocol. Symmetric ratchet advances chain keys per message. Full DH Double Ratchet is NOT active.",
  },
  {
    version: 2,
    id: "quepii-double-ratchet-v2",
    algorithm_suite: "libsignal-compatible-double-ratchet",
    key_format: "pending-gate1",
    session_format: "pending-gate1",
    message_format: "pending-gate1",
    supported_clients: [],
    migration_strategy: "blocked_pending_gate1",
    status: "UNSUPPORTED",
    capabilities: {
      x3dh: true,
      symmetric_ratchet: true,
      double_ratchet_dh: true,
      forward_secrecy_symmetric: true,
      post_compromise_security: true,
    },
    notes:
      "BLOCKED: No mature libsignal (or equivalent) dependency is integrated for web + React Native with durable session interoperability. Do not fake with custom DH ratchet.",
  },
] as const;

export const CURRENT_CRYPTO_PROTOCOL_VERSION = 1;

export function getCryptoProtocol(version: number): CryptoProtocolDefinition | undefined {
  return CRYPTO_PROTOCOLS.find((p) => p.version === version);
}

export function getCurrentCryptoProtocol(): CryptoProtocolDefinition {
  const current = getCryptoProtocol(CURRENT_CRYPTO_PROTOCOL_VERSION);
  if (!current) throw new Error("CURRENT_CRYPTO_PROTOCOL_VERSION missing from registry");
  return current;
}

export function isProtocolSupported(version: number): boolean {
  const p = getCryptoProtocol(version);
  return Boolean(p && (p.status === "CURRENT" || p.status === "SUPPORTED_LEGACY"));
}

export function doubleRatchetStatus(): {
  status: "BLOCKED" | "IMPLEMENTED";
  reason: string;
  gate: string;
} {
  const v2 = getCryptoProtocol(2);
  return {
    status: "BLOCKED",
    reason:
      v2?.notes ??
      "Double Ratchet v2 requires Gate 1 library validation before implementation.",
    gate: "CRYPTOGRAPHY_SPEC Gate 1 — Library Validation",
  };
}

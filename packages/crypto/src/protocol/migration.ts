/**
 * Crypto migration / recovery helpers (Module 71).
 *
 * Rules:
 * - Never upload raw private keys to the backend.
 * - Never delete old valid session state before new state is confirmed.
 * - Administrators cannot decrypt user conversations.
 * - Password reset ≠ E2EE key recovery.
 */

import {
  CURRENT_CRYPTO_PROTOCOL_VERSION,
  getCryptoProtocol,
  isProtocolSupported,
  type CryptoProtocolStatus,
  type MigrationStrategy,
} from "./registry.js";

export type MigrationPlan = {
  from_version: number;
  to_version: number;
  strategy: MigrationStrategy;
  status: CryptoProtocolStatus;
  safe_to_retire_old: boolean;
  reason: string;
};

export type RecoveryOption =
  | "reestablish_session"
  | "device_to_device"
  | "revoke_lost_device"
  | "security_reset"
  | "blocked_key_backup";

/**
 * Plan a migration. Does not mutate session state.
 * v1 → v2 is BLOCKED until Gate 1 lands a mature Double Ratchet implementation.
 */
export function planMigration(fromVersion: number, toVersion: number): MigrationPlan {
  const from = getCryptoProtocol(fromVersion);
  const to = getCryptoProtocol(toVersion);

  if (!from) {
    return {
      from_version: fromVersion,
      to_version: toVersion,
      strategy: "none",
      status: "CORRUPTED",
      safe_to_retire_old: false,
      reason: "Unknown source protocol version — preserve local state and require recovery.",
    };
  }

  if (!to || !isProtocolSupported(toVersion)) {
    return {
      from_version: fromVersion,
      to_version: toVersion,
      strategy: to?.migration_strategy ?? "blocked_pending_gate1",
      status: "UNSUPPORTED",
      safe_to_retire_old: false,
      reason:
        to?.notes ??
        "Target protocol unsupported. Preserve old session; do not destroy ciphertext access.",
    };
  }

  if (fromVersion === toVersion) {
    return {
      from_version: fromVersion,
      to_version: toVersion,
      strategy: "none",
      status: "CURRENT",
      safe_to_retire_old: false,
      reason: "Already on target protocol.",
    };
  }

  return {
    from_version: fromVersion,
    to_version: toVersion,
    strategy: "reestablish_session",
    status: "MIGRATION_AVAILABLE",
    safe_to_retire_old: false,
    reason:
      "Re-establish a new session after both peers support the target version; retire old state only after verified encrypt/decrypt.",
  };
}

export function listRecoveryOptions(input: {
  hasLocalSession: boolean;
  deviceRevoked: boolean;
  protocolVersion: number;
}): RecoveryOption[] {
  const options: RecoveryOption[] = [];
  if (input.deviceRevoked) {
    options.push("revoke_lost_device");
  }
  if (input.hasLocalSession && isProtocolSupported(input.protocolVersion)) {
    options.push("reestablish_session");
  }
  options.push("device_to_device");
  options.push("security_reset");
  // Encrypted key backup is not implemented — do not offer admin recovery.
  options.push("blocked_key_backup");
  return options;
}

/**
 * Lost-device playbook (client-side orchestration checklist).
 * Server still owns device revocation authorization.
 */
export function lostDeviceRecoverySteps(): readonly string[] {
  return [
    "Authenticate on a trusted device",
    "Revoke the lost device via /v1/devices/:id/revoke",
    "Confirm realtime/call sessions for that device are closed",
    "On replacement device: register new device identity + prekeys",
    "Re-establish X3DH session with partner device(s)",
    "Do not restore revoked device session state",
  ] as const;
}

export function currentProtocolVersion(): number {
  return CURRENT_CRYPTO_PROTOCOL_VERSION;
}

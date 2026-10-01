import { fingerprintIdentityKeys } from "../identity/index.js";

/**
 * Safety-number style fingerprint for device identity verification.
 * Unexpected identity changes MUST be detected and surfaced (CRYPTOGRAPHY_SPEC).
 */
function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i]! !== b[i]!) return a[i]! - b[i]!;
  }
  return a.length - b.length;
}

export function computeSafetyNumber(
  localIdentityPublicKey: Uint8Array,
  remoteIdentityPublicKey: Uint8Array,
): string {
  const ordered =
    compareBytes(localIdentityPublicKey, remoteIdentityPublicKey) <= 0
      ? [localIdentityPublicKey, remoteIdentityPublicKey]
      : [remoteIdentityPublicKey, localIdentityPublicKey];
  return fingerprintIdentityKeys(ordered);
}

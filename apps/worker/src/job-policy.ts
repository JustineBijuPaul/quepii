/**
 * Pure job-policy helpers (Module 30/31) — unit-tested without I/O.
 * Workers operate on IDs / ciphertext keys only — never plaintext.
 */

export const MAX_JOB_ATTEMPTS = 5;
export const STALE_RUNNING_MINUTES = 10;

/** Exponential backoff with jitter, capped at 300s. */
export function deletionBackoffSeconds(attempts: number, jitter = Math.random()): number {
  const a = Math.max(1, Math.min(attempts, 16));
  const base = 2 ** a;
  const j = Math.floor(Math.max(0, Math.min(1, jitter)) * 10);
  return Math.min(300, base + j);
}

export function shouldDeadLetter(attempts: number): boolean {
  return attempts > MAX_JOB_ATTEMPTS;
}

/** Reject push outbox items that appear to contain private sentinel/plaintext markers. */
export function isUnsafePushOutboxPayload(item: string): boolean {
  return (
    item.includes("QUEPII_PRIVATE") ||
    item.includes("QUEPII_STORAGE_PRIVATE") ||
    item.includes("QUEPII_LOCAL_PRIVATE") ||
    item.includes("QUEPII_TEST_PRIVATE") ||
    item.includes("QUEPII_NOTIFICATION_E2EE_SENTINEL_2026")
  );
}

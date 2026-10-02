/**
 * Module 83 — structured redaction before log serialization.
 * Never rely solely on developers remembering not to log secrets.
 */

const SENSITIVE_KEY =
  /^(password|passwd|secret|token|authorization|cookie|ciphertext|private_key|refresh_token|access_token|otp|credential|api_key|jwt|turn_secret|database_url|redis_url|backup_encryption)/i;

const SENSITIVE_VALUE =
  /(?:Bearer\s+[A-Za-z0-9._\-+=/]+)|(?:-----BEGIN [A-Z ]*PRIVATE KEY-----)|(?:postgres(?:ql)?:\/\/[^\s"']+)|(?:redis(?:s)?:\/\/[^\s"']+)/i;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}

/** Deep-redact objects for logging. Never returns original sensitive strings. */
export function redactForLog(input: unknown, depth = 0): unknown {
  if (depth > 8) return "[MAX_DEPTH]";
  if (input == null) return input;
  if (typeof input === "string") {
    if (SENSITIVE_VALUE.test(input)) return "[REDACTED]";
    if (input.length > 2000) return `${input.slice(0, 64)}…[truncated]`;
    return input;
  }
  if (typeof input === "number" || typeof input === "boolean") return input;
  if (Array.isArray(input)) return input.map((v) => redactForLog(v, depth + 1));
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (isSensitiveKey(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactForLog(v, depth + 1);
      }
    }
    return out;
  }
  return String(input);
}

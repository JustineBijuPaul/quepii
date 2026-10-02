/**
 * Module 83 — stable operational error categories for logs/metrics.
 * API ErrorCodes remain the wire contract; these map ops signals.
 */

export const OpsErrorCategory = {
  AUTHENTICATION_ERROR: "AUTHENTICATION_ERROR",
  AUTHORIZATION_ERROR: "AUTHORIZATION_ERROR",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  RATE_LIMIT_ERROR: "RATE_LIMIT_ERROR",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  DATABASE_ERROR: "DATABASE_ERROR",
  REDIS_ERROR: "REDIS_ERROR",
  OBJECT_STORAGE_ERROR: "OBJECT_STORAGE_ERROR",
  WEBSOCKET_ERROR: "WEBSOCKET_ERROR",
  PUSH_ERROR: "PUSH_ERROR",
  WEBRTC_SIGNALING_ERROR: "WEBRTC_SIGNALING_ERROR",
  TURN_ERROR: "TURN_ERROR",
  CRYPTO_ERROR: "CRYPTO_ERROR",
  EXTERNAL_PROVIDER_ERROR: "EXTERNAL_PROVIDER_ERROR",
  INTERNAL_ERROR: "INTERNAL_ERROR",
  CONFIGURATION_ERROR: "CONFIGURATION_ERROR",
  SECRET_MANAGEMENT_ERROR: "SECRET_MANAGEMENT_ERROR",
  BACKUP_ERROR: "BACKUP_ERROR",
  RESTORE_ERROR: "RESTORE_ERROR",
} as const;

export type OpsErrorCategoryName = (typeof OpsErrorCategory)[keyof typeof OpsErrorCategory];

/** Map API / HTTP style codes → ops category for metrics. */
export function categorizeErrorCode(code: string | undefined, status?: number): OpsErrorCategoryName {
  if (!code && status) {
    if (status === 401) return OpsErrorCategory.AUTHENTICATION_ERROR;
    if (status === 403) return OpsErrorCategory.AUTHORIZATION_ERROR;
    if (status === 404) return OpsErrorCategory.NOT_FOUND;
    if (status === 409) return OpsErrorCategory.CONFLICT;
    if (status === 429) return OpsErrorCategory.RATE_LIMIT_ERROR;
    if (status >= 500) return OpsErrorCategory.INTERNAL_ERROR;
  }
  const c = (code ?? "").toUpperCase();
  if (c.includes("UNAUTHORIZED") || c.includes("SESSION") || c === "DEVICE_REVOKED") {
    return OpsErrorCategory.AUTHENTICATION_ERROR;
  }
  if (c.includes("FORBIDDEN") || c.includes("NOT_AUTHORIZED") || c.includes("BLOCKED")) {
    return OpsErrorCategory.AUTHORIZATION_ERROR;
  }
  if (c.includes("VALIDATION") || c.includes("INVALID") || c.includes("MESSAGE_INVALID")) {
    return OpsErrorCategory.VALIDATION_ERROR;
  }
  if (c.includes("RATE_LIMIT")) return OpsErrorCategory.RATE_LIMIT_ERROR;
  if (c.includes("NOT_FOUND")) return OpsErrorCategory.NOT_FOUND;
  if (c.includes("CONFLICT") || c.includes("ALREADY") || c.includes("DUPLICATE")) {
    return OpsErrorCategory.CONFLICT;
  }
  if (c.includes("CRYPTO")) return OpsErrorCategory.CRYPTO_ERROR;
  if (c.includes("CALL") || c.includes("TURN")) return OpsErrorCategory.WEBRTC_SIGNALING_ERROR;
  if (c.includes("ATTACHMENT") || c.includes("UPLOAD") || c.includes("MEDIA")) {
    return OpsErrorCategory.OBJECT_STORAGE_ERROR;
  }
  if (c.includes("SECRET")) return OpsErrorCategory.SECRET_MANAGEMENT_ERROR;
  if (c.includes("BACKUP")) return OpsErrorCategory.BACKUP_ERROR;
  if (c.includes("RESTORE")) return OpsErrorCategory.RESTORE_ERROR;
  return OpsErrorCategory.INTERNAL_ERROR;
}

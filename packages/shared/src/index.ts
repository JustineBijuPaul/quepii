import { createHash, randomUUID } from "node:crypto";

export function newId(): string {
  return randomUUID();
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function canonicalUserPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const ErrorCodes = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  RESOURCE_NOT_FOUND: "RESOURCE_NOT_FOUND",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  ALREADY_CONNECTED: "ALREADY_CONNECTED",
  CONNECTION_ALREADY_ACTIVE: "ALREADY_CONNECTED",
  INVITE_INVALID: "INVITE_INVALID",
  CONNECTION_TOKEN_EXPIRED: "INVITE_INVALID",
  CONNECTION_TOKEN_USED: "INVITE_INVALID",
  DEVICE_REVOKED: "DEVICE_REVOKED",
  DEVICE_NOT_AUTHORIZED: "DEVICE_NOT_AUTHORIZED",
  SESSION_REVOKED: "SESSION_REVOKED",
  SESSION_INVALID: "SESSION_INVALID",
  CRYPTO_VERIFICATION_FAILED: "CRYPTO_VERIFICATION_FAILED",
  MESSAGE_UNAUTHORIZED: "MESSAGE_UNAUTHORIZED",
  MESSAGE_INVALID: "MESSAGE_INVALID",
  MESSAGE_DUPLICATE: "MESSAGE_DUPLICATE",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

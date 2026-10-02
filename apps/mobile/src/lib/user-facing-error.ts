/**
 * Module 47/48 — Map technical failures to user-safe copy on mobile.
 */

export type AsyncUiState =
  | "idle"
  | "loading"
  | "success"
  | "empty"
  | "offline"
  | "retrying"
  | "failed"
  | "unauthorized"
  | "forbidden"
  | "expired"
  | "conflict"
  | "rate_limited"
  | "server_error";

export function classifyHttpLike(err: unknown): AsyncUiState {
  const status = (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (status === 401 || lower.includes("unauthorized")) return "unauthorized";
  if (status === 403 || lower.includes("forbidden")) return "forbidden";
  if (status === 429 || lower.includes("rate")) return "rate_limited";
  if (status === 409 || lower.includes("conflict")) return "conflict";
  if (status && status >= 500) return "server_error";
  if (lower.includes("offline") || lower.includes("network") || lower.includes("failed to fetch")) {
    return "offline";
  }
  if (lower.includes("expired") || lower.includes("session")) return "expired";
  return "failed";
}

const COPY: Record<AsyncUiState, string> = {
  idle: "",
  loading: "Loading…",
  success: "",
  empty: "Nothing here yet.",
  offline: "You're offline. We'll keep trying when you're back online.",
  retrying: "Retrying…",
  failed: "Something went wrong. Your data is safe — try again.",
  unauthorized: "Your session expired. Please sign in again.",
  forbidden: "You don't have access to that.",
  expired: "This session expired. Please sign in again.",
  conflict: "That change conflicted with a newer update. Try again.",
  rate_limited: "You're going a bit fast. Wait a moment and try again.",
  server_error: "We couldn't reach Quepii just now. Try again in a moment.",
};

export function userFacingMessage(err: unknown, fallback?: string): string {
  const state = classifyHttpLike(err);
  if (state === "failed" && fallback) return fallback;
  return COPY[state] || fallback || COPY.failed;
}

export function messageSendCopy(opts: {
  offline?: boolean;
  queued?: boolean;
  failed?: boolean;
  retrying?: boolean;
}): string {
  if (opts.failed) {
    return "We couldn't send your message. It's saved on this device — tap to retry.";
  }
  if (opts.retrying) return "Retrying send…";
  if (opts.offline || opts.queued) {
    return "You're offline. Messages will be sent when you're back online.";
  }
  return "Message sent.";
}

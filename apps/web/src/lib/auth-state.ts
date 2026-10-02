/**
 * Module 60 / 94 — Web authentication state machine (centralized).
 */

export type AuthState =
  | "BOOTING"
  | "RESTORING_SESSION"
  | "UNAUTHENTICATED"
  | "AUTHENTICATING"
  | "AUTHENTICATED"
  | "REFRESHING"
  | "SESSION_EXPIRED"
  | "SESSION_REVOKED"
  | "LOGGING_OUT"
  | "ERROR";

/** Allowed transitions — Module 94 prevents impossible jumps. */
export const AUTH_TRANSITIONS: Record<AuthState, readonly AuthState[]> = {
  BOOTING: ["RESTORING_SESSION", "UNAUTHENTICATED", "AUTHENTICATED", "ERROR"],
  RESTORING_SESSION: ["UNAUTHENTICATED", "AUTHENTICATED", "SESSION_EXPIRED", "SESSION_REVOKED", "ERROR"],
  UNAUTHENTICATED: ["AUTHENTICATING", "BOOTING", "ERROR"],
  AUTHENTICATING: ["AUTHENTICATED", "UNAUTHENTICATED", "ERROR", "SESSION_EXPIRED"],
  AUTHENTICATED: ["REFRESHING", "LOGGING_OUT", "SESSION_EXPIRED", "SESSION_REVOKED", "ERROR"],
  REFRESHING: ["AUTHENTICATED", "SESSION_EXPIRED", "SESSION_REVOKED", "UNAUTHENTICATED", "ERROR"],
  SESSION_EXPIRED: ["UNAUTHENTICATED", "AUTHENTICATING", "LOGGING_OUT"],
  SESSION_REVOKED: ["UNAUTHENTICATED", "LOGGING_OUT"],
  LOGGING_OUT: ["UNAUTHENTICATED"],
  ERROR: ["UNAUTHENTICATED", "BOOTING", "RESTORING_SESSION"],
};

export function canTransitionAuth(from: AuthState, to: AuthState): boolean {
  if (from === to) return true;
  return AUTH_TRANSITIONS[from].includes(to);
}

let authState: AuthState = "BOOTING";
const listeners = new Set<(s: AuthState) => void>();

export function getAuthState(): AuthState {
  return authState;
}

export function setAuthState(next: AuthState, opts?: { force?: boolean }) {
  if (!opts?.force && !canTransitionAuth(authState, next)) {
    // Fail closed for impossible transitions in production paths.
    if (typeof process !== "undefined" && process.env.NODE_ENV === "test") {
      throw new Error(`Invalid auth transition ${authState} → ${next}`);
    }
    return;
  }
  authState = next;
  for (const l of listeners) l(authState);
}

export function onAuthState(listener: (s: AuthState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isAuthenticatedState(s: AuthState = authState): boolean {
  return s === "AUTHENTICATED";
}

/** Safe post-auth destination from query `next` (connect deep links only). */
export function safePostAuthPath(next: string | null | undefined): string {
  if (!next) return "/connect";
  try {
    const path = next.startsWith("/") ? next : new URL(next, "https://quepii.local").pathname + (new URL(next, "https://quepii.local").search || "");
    if (path.startsWith("/connect")) return path;
  } catch {
    /* ignore */
  }
  return "/connect";
}

export const PENDING_INVITE_KEY = "quepii_pending_invite";

export function rememberPendingInvite(token: string | null) {
  if (typeof window === "undefined") return;
  if (!token) sessionStorage.removeItem(PENDING_INVITE_KEY);
  else sessionStorage.setItem(PENDING_INVITE_KEY, token);
}

export function takePendingInvite(): string | null {
  if (typeof window === "undefined") return null;
  const t = sessionStorage.getItem(PENDING_INVITE_KEY);
  return t;
}

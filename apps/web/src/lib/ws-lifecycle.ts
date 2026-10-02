/**
 * Module 65 — Client WebSocket lifecycle helpers (pure).
 */

export type WsClientState =
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING"
  | "AUTHENTICATING"
  | "AUTHENTICATED"
  | "CLOSING"
  | "FAILED";

/** Bounded exponential backoff with jitter (ms). */
export function wsReconnectDelayMs(attempt: number, jitter = Math.random()): number {
  const a = Math.max(0, Math.min(attempt, 8));
  const base = Math.min(30_000, 1_000 * 2 ** a);
  return Math.floor(base * (0.7 + jitter * 0.6));
}

export function nextWsState(
  current: WsClientState,
  event: "open" | "auth_ok" | "close" | "error" | "reconnect" | "auth_fail",
): WsClientState {
  switch (event) {
    case "open":
      return current === "RECONNECTING" || current === "CONNECTING" ? "AUTHENTICATING" : "AUTHENTICATING";
    case "auth_ok":
      return "AUTHENTICATED";
    case "reconnect":
      return "RECONNECTING";
    case "close":
      return current === "CLOSING" ? "DISCONNECTED" : "RECONNECTING";
    case "auth_fail":
      return "FAILED";
    case "error":
      return "FAILED";
    default:
      return current;
  }
}

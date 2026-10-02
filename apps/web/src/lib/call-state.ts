/**
 * Module 67 — Call state machine (pure).
 */

export type CallState =
  | "IDLE"
  | "OUTGOING_RINGING"
  | "INCOMING_RINGING"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING"
  | "ENDED"
  | "REJECTED"
  | "MISSED"
  | "FAILED"
  | "CANCELLED";

export function reduceCallState(
  current: CallState,
  event:
    | "start_outgoing"
    | "incoming"
    | "accept"
    | "connected"
    | "ice_restart"
    | "reconnected"
    | "reject"
    | "cancel"
    | "end"
    | "timeout"
    | "fail",
): CallState {
  switch (event) {
    case "start_outgoing":
      return current === "IDLE" ? "OUTGOING_RINGING" : current;
    case "incoming":
      return current === "IDLE" ? "INCOMING_RINGING" : current;
    case "accept":
      return current === "INCOMING_RINGING" || current === "OUTGOING_RINGING"
        ? "CONNECTING"
        : current;
    case "connected":
      return "CONNECTED";
    case "ice_restart":
      return current === "CONNECTED" ? "RECONNECTING" : current;
    case "reconnected":
      return current === "RECONNECTING" ? "CONNECTED" : current;
    case "reject":
      return "REJECTED";
    case "cancel":
      return "CANCELLED";
    case "end":
      return "ENDED";
    case "timeout":
      return current === "OUTGOING_RINGING" || current === "INCOMING_RINGING" ? "MISSED" : current;
    case "fail":
      return "FAILED";
    default:
      return current;
  }
}

export function callStateLabel(state: CallState): string {
  switch (state) {
    case "IDLE":
      return "";
    case "OUTGOING_RINGING":
      return "Calling…";
    case "INCOMING_RINGING":
      return "Incoming call";
    case "CONNECTING":
      return "Connecting…";
    case "CONNECTED":
      return "Connected";
    case "RECONNECTING":
      return "Reconnecting…";
    case "ENDED":
      return "Call ended";
    case "REJECTED":
      return "Call declined";
    case "MISSED":
      return "Missed call";
    case "FAILED":
      return "Call failed";
    case "CANCELLED":
      return "Call cancelled";
    default:
      return "";
  }
}

/** WebSocket / realtime protocol envelopes (API_SPEC §71–74). */

export type WsClientEventType =
  | "ping"
  | "typing.start"
  | "typing.stop"
  | "presence.update"
  | "call.signal";

export type WsServerEventType =
  | "pong"
  | "message.new"
  | "message.delivered"
  | "message.read"
  | "typing"
  | "presence"
  | "connection.changed"
  | "device.security"
  | "call.signal"
  | "error";

export interface WsEnvelope<T = unknown> {
  type: string;
  event_id: string;
  request_id?: string;
  ts: string;
  payload: T;
}

function newEventId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function wsEnvelope<T>(type: string, payload: T, requestId?: string): WsEnvelope<T> {
  return {
    type,
    event_id: newEventId(),
    request_id: requestId,
    ts: new Date().toISOString(),
    payload,
  };
}

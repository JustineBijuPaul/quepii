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
  request_id?: string;
  ts: string;
  payload: T;
}

export function wsEnvelope<T>(type: string, payload: T, requestId?: string): WsEnvelope<T> {
  return {
    type,
    request_id: requestId,
    ts: new Date().toISOString(),
    payload,
  };
}

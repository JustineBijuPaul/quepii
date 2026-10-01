import type { FastifyInstance } from "fastify";
import { wsEnvelope } from "@quepii/protocol";
import { verifyAccessToken } from "../modules/auth/tokens.js";
import { pool } from "../infrastructure/db.js";
import { hub } from "./hub.js";
import { setDevicePresence, setTyping, touchPresence } from "../modules/presence/service.js";
import { signalCall } from "../modules/calls/service.js";

export async function wsRoutes(app: FastifyInstance) {
  app.get("/v1/ws", { websocket: true }, async (socket, request) => {
    const url = new URL(request.url, "http://localhost");
    const token =
      url.searchParams.get("access_token") ??
      (request.headers.authorization?.startsWith("Bearer ")
        ? request.headers.authorization.slice(7)
        : null);

    if (!token) {
      socket.close(4401, "unauthorized");
      return;
    }

    let auth;
    try {
      const claims = await verifyAccessToken(token);
      const session = await pool.query(
        `SELECT s.revoked_at, d.status AS device_status
         FROM sessions s JOIN devices d ON d.id = s.device_id
         WHERE s.id = $1 AND s.user_id = $2 AND s.device_id = $3`,
        [claims.session_id, claims.sub, claims.device_id],
      );
      if (!session.rows[0] || session.rows[0].revoked_at || session.rows[0].device_status !== "active") {
        socket.close(4401, "unauthorized");
        return;
      }
      auth = { userId: claims.sub, deviceId: claims.device_id };
    } catch {
      socket.close(4401, "unauthorized");
      return;
    }

    hub.add({ userId: auth.userId, deviceId: auth.deviceId, socket });
    await setDevicePresence(auth.userId, auth.deviceId, "online");
    socket.send(JSON.stringify(wsEnvelope("pong", { ok: true })));

    socket.on("message", async (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === "ping") {
          await touchPresence(auth.userId, auth.deviceId);
          socket.send(JSON.stringify(wsEnvelope("pong", { ok: true })));
          return;
        }
        if (msg.type === "presence.update") {
          const state = String(msg.payload?.state ?? "online") as
            | "online"
            | "away"
            | "offline"
            | "in_call";
          if (!["online", "away", "offline", "in_call"].includes(state)) return;
          await setDevicePresence(auth.userId, auth.deviceId, state);
          return;
        }
        if (msg.type === "typing.start" || msg.type === "typing.stop") {
          await setTyping(auth.userId, auth.deviceId, msg.type === "typing.start");
          return;
        }
        if (msg.type === "call.signal") {
          const callId = String(msg.payload?.call_id ?? "");
          const action = String(msg.payload?.action ?? "");
          if (!callId || !["offer", "answer", "ice", "end", "reject"].includes(action)) {
            socket.send(
              JSON.stringify(
                wsEnvelope("error", { code: "VALIDATION_ERROR", message: "Invalid call signal" }),
              ),
            );
            return;
          }
          const { call_id: _c, action: _a, ...rest } = msg.payload ?? {};
          await signalCall(
            auth,
            callId,
            action as "offer" | "answer" | "ice" | "end" | "reject",
            rest,
          );
        }
      } catch {
        socket.send(
          JSON.stringify(wsEnvelope("error", { code: "VALIDATION_ERROR", message: "Invalid event" })),
        );
      }
    });

    socket.on("close", () => {
      hub.remove(auth.userId, auth.deviceId);
      void setDevicePresence(auth.userId, auth.deviceId, "offline");
    });
  });
}

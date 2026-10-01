import type { FastifyInstance } from "fastify";
import { wsEnvelope } from "@quepii/protocol";
import { verifyAccessToken } from "../modules/auth/tokens.js";
import { pool } from "../infrastructure/db.js";
import { hub } from "./hub.js";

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
    socket.send(JSON.stringify(wsEnvelope("pong", { ok: true })));

    socket.on("message", async (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; payload?: Record<string, unknown> };
        if (msg.type === "ping") {
          socket.send(JSON.stringify(wsEnvelope("pong", { ok: true })));
          return;
        }
        if (msg.type === "typing.start" || msg.type === "typing.stop") {
          // Presence/typing are ephemeral — authorize via active connection, never persist typing.
          const me = await pool.query(
            `SELECT active_connection_id FROM users WHERE id = $1`,
            [auth.userId],
          );
          const connectionId = me.rows[0]?.active_connection_id as string | undefined;
          if (!connectionId) return;
          const partner = await pool.query(
            `SELECT user_a_id, user_b_id FROM connections WHERE id = $1 AND status = 'connected'`,
            [connectionId],
          );
          const row = partner.rows[0];
          if (!row) return;
          const partnerId = row.user_a_id === auth.userId ? row.user_b_id : row.user_a_id;
          hub.publishToUser(partnerId, wsEnvelope("typing", {
            state: msg.type === "typing.start" ? "start" : "stop",
            from_user_id: auth.userId,
          }));
        }
      } catch {
        socket.send(
          JSON.stringify(wsEnvelope("error", { code: "VALIDATION_ERROR", message: "Invalid event" })),
        );
      }
    });

    socket.on("close", () => {
      hub.remove(auth.userId, auth.deviceId);
    });
  });
}

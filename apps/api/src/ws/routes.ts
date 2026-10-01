import type { FastifyInstance } from "fastify";
import { wsEnvelope } from "@quepii/protocol";
import { verifyAccessToken } from "../modules/auth/tokens.js";
import { pool } from "../infrastructure/db.js";
import { redis } from "../infrastructure/redis.js";
import { hub } from "./hub.js";
import { setDevicePresence, setTyping, touchPresence } from "../modules/presence/service.js";
import { signalCall } from "../modules/calls/service.js";
import { isBlockedEitherWay } from "../modules/blocks/service.js";

function extractToken(request: {
  url: string;
  headers: Record<string, unknown>;
}): string | null {
  const auth = request.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    return auth.slice(7);
  }

  // Prefer Sec-WebSocket-Protocol: "quepii, bearer.<token>" (avoids query-string leakage)
  const proto = request.headers["sec-websocket-protocol"];
  const protoStr = Array.isArray(proto) ? proto.join(",") : typeof proto === "string" ? proto : "";
  for (const part of protoStr.split(",").map((p) => p.trim())) {
    if (part.startsWith("bearer.")) return part.slice("bearer.".length);
  }

  // Legacy query token — accepted only for transitional clients; prefer protocol header.
  const url = new URL(request.url, "http://localhost");
  return url.searchParams.get("access_token");
}

async function authenticateToken(token: string) {
  const claims = await verifyAccessToken(token);
  const session = await pool.query(
    `SELECT s.revoked_at, d.status AS device_status
     FROM sessions s JOIN devices d ON d.id = s.device_id
     WHERE s.id = $1 AND s.user_id = $2 AND s.device_id = $3`,
    [claims.session_id, claims.sub, claims.device_id],
  );
  if (!session.rows[0] || session.rows[0].revoked_at || session.rows[0].device_status !== "active") {
    return null;
  }
  return { userId: claims.sub, deviceId: claims.device_id };
}

async function rateLimitWs(userId: string): Promise<boolean> {
  const key = `rl:ws:${userId}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 1);
  return count <= 40;
}

export async function wsRoutes(app: FastifyInstance) {
  app.get("/v1/ws", { websocket: true }, async (socket, request) => {
    let auth = null as { userId: string; deviceId: string } | null;
    const initialToken = extractToken(request as never);

    if (initialToken) {
      try {
        auth = await authenticateToken(initialToken);
      } catch {
        auth = null;
      }
    }

    // Allow first-message auth within 5s (avoids putting JWT in URL)
    if (!auth) {
      const ok = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => resolve(false), 2000);
        const onMsg = async (raw: unknown) => {
          try {
            const msg = JSON.parse(String(raw)) as {
              type?: string;
              payload?: { access_token?: string };
            };
            if (msg.type !== "auth" || !msg.payload?.access_token) {
              resolve(false);
              return;
            }
            auth = await authenticateToken(msg.payload.access_token);
            clearTimeout(timer);
            socket.off("message", onMsg);
            resolve(Boolean(auth));
          } catch {
            clearTimeout(timer);
            socket.off("message", onMsg);
            resolve(false);
          }
        };
        socket.on("message", onMsg);
      });
      if (!ok || !auth) {
        socket.close(4401, "unauthorized");
        return;
      }
    }

    // Echo selected subprotocol if client offered bearer.*
    const proto = request.headers["sec-websocket-protocol"];
    if (typeof proto === "string" && proto.includes("quepii")) {
      // Fastify/ws typically handles this; no-op if already negotiated.
    }

    hub.add({ userId: auth.userId, deviceId: auth.deviceId, socket });
    await setDevicePresence(auth.userId, auth.deviceId, "online");
    socket.send(JSON.stringify(wsEnvelope("pong", { ok: true, resumed: true })));

    socket.on("message", async (raw) => {
      try {
        if (!(await rateLimitWs(auth!.userId))) {
          socket.send(
            JSON.stringify(wsEnvelope("error", { code: "RATE_LIMITED", message: "Slow down" })),
          );
          return;
        }
        hub.touch(auth!.userId, auth!.deviceId);
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type === "auth") return; // already authenticated
        if (msg.type === "ping") {
          await touchPresence(auth!.userId, auth!.deviceId);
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
          await setDevicePresence(auth!.userId, auth!.deviceId, state);
          return;
        }
        if (msg.type === "typing.start" || msg.type === "typing.stop") {
          const partner = await pool.query(
            `SELECT CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END AS partner_id
             FROM users u
             JOIN connections c ON c.id = u.active_connection_id AND c.status = 'connected'
             WHERE u.id = $1`,
            [auth!.userId],
          );
          const partnerId = partner.rows[0]?.partner_id as string | undefined;
          if (partnerId && (await isBlockedEitherWay(auth!.userId, partnerId))) return;
          await setTyping(auth!.userId, auth!.deviceId, msg.type === "typing.start");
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
            auth!,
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
      hub.remove(auth!.userId, auth!.deviceId);
      void setDevicePresence(auth!.userId, auth!.deviceId, "offline");
    });
  });
}

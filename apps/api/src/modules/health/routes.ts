import type { FastifyInstance } from "fastify";
import { pool } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";
import { hub } from "../../ws/hub.js";
import { turnMetricsSnapshot } from "../calls/metrics.js";

const startedAt = Date.now();

export async function healthRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({ status: "ok" }));

  app.get("/ready", async (_request, reply) => {
    try {
      await pool.query("SELECT 1");
      const pong = await redis.ping();
      if (pong !== "PONG") throw new Error("redis unavailable");
      return { status: "ready" };
    } catch {
      return reply.status(503).send({ status: "not_ready" });
    }
  });

  app.get("/v1/health", async () => ({ status: "ok" }));
  app.get("/v1/ready", async (_request, reply) => {
    try {
      await pool.query("SELECT 1");
      await redis.ping();
      return { status: "ready" };
    } catch {
      return reply.status(503).send({ status: "not_ready" });
    }
  });

  /**
   * Privacy-safe process metrics — no account/message content.
   */
  app.get("/v1/health/metrics", async () => {
    let pushDepth = 0;
    try {
      pushDepth = await redis.llen("push:outbox");
    } catch {
      pushDepth = -1;
    }
    return {
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
      ws_local_connections: hub.connectedCount(),
      push_outbox_depth: pushDepth,
      node_memory_rss: process.memoryUsage().rss,
      turn: turnMetricsSnapshot(),
    };
  });
}

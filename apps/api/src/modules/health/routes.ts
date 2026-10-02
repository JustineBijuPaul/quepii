import type { FastifyInstance } from "fastify";
import { pool } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";
import { hub } from "../../ws/hub.js";
import { turnMetricsSnapshot } from "../calls/metrics.js";
import { metrics } from "../../infrastructure/observability/metrics.js";
import { secretsProviderMode } from "../../infrastructure/secrets.js";

const startedAt = Date.now();

async function checkDb(): Promise<"ok" | "error"> {
  try {
    await pool.query("SELECT 1");
    return "ok";
  } catch {
    return "error";
  }
}

async function checkRedis(): Promise<"ok" | "error"> {
  try {
    const pong = await redis.ping();
    return pong === "PONG" ? "ok" : "error";
  } catch {
    return "error";
  }
}

export async function healthRoutes(app: FastifyInstance) {
  /** Liveness — process alive (no dependency checks). */
  app.get("/health", async () => ({ status: "ok" }));
  app.get("/v1/health", async () => ({ status: "ok" }));
  app.get("/v1/health/live", async () => ({
    status: "alive",
    uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
  }));

  /** Readiness — safe to receive traffic. */
  app.get("/ready", async (_request, reply) => {
    const db = await checkDb();
    const redisStatus = await checkRedis();
    if (db !== "ok" || redisStatus !== "ok") {
      return reply.status(503).send({ status: "not_ready" });
    }
    return { status: "ready" };
  });
  app.get("/v1/ready", async (_request, reply) => {
    const db = await checkDb();
    const redisStatus = await checkRedis();
    if (db !== "ok" || redisStatus !== "ok") {
      return reply.status(503).send({ status: "not_ready" });
    }
    return { status: "ready" };
  });
  app.get("/v1/health/ready", async (_request, reply) => {
    const db = await checkDb();
    const redisStatus = await checkRedis();
    if (db !== "ok" || redisStatus !== "ok") {
      return reply.status(503).send({ status: "not_ready" });
    }
    return { status: "ready" };
  });

  /**
   * Deep health — dependency summary without internal hostnames/secrets.
   * Do not expose connection strings or vault contents.
   */
  app.get("/v1/health/deep", async (_request, reply) => {
    const db = await checkDb();
    const redisStatus = await checkRedis();
    let pushDepth = -1;
    try {
      pushDepth = await redis.llen("push:outbox");
    } catch {
      pushDepth = -1;
    }
    const ok = db === "ok" && redisStatus === "ok";
    const body = {
      status: ok ? "healthy" : "degraded",
      checks: {
        postgresql: db,
        redis: redisStatus,
        object_storage: "not_probed",
        secrets_provider: secretsProviderMode(),
        secrets_available: secretsProviderMode() === "env" || process.env.SECRETS_OK === "1" ? "assumed" : "unknown",
      },
      push_outbox_depth: pushDepth,
      ws_local_connections: hub.connectedCount(),
    };
    if (!ok) return reply.status(503).send(body);
    return body;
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
    return metrics.snapshot({
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000),
      ws_local_connections: hub.connectedCount(),
      push_outbox_depth: pushDepth,
      node_memory_rss: process.memoryUsage().rss,
      turn: turnMetricsSnapshot(),
    });
  });
}

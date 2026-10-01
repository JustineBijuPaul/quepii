import type { FastifyInstance } from "fastify";
import { pool } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";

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

  // Spec-compatible aliases under /v1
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
}

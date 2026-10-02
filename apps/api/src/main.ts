import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import { randomUUID } from "node:crypto";
import { env } from "./config/env.js";
import { secretsProviderMode } from "./infrastructure/secrets.js";
import { connectRedis } from "./infrastructure/redis.js";
import { pool } from "./infrastructure/db.js";
import { authRoutes } from "./modules/auth/routes.js";
import { userRoutes } from "./modules/users/routes.js";
import { deviceRoutes } from "./modules/devices/routes.js";
import { connectionRoutes } from "./modules/connections/routes.js";
import { messageRoutes } from "./modules/messages/routes.js";
import { mediaRoutes } from "./modules/media/routes.js";
import { snapRoutes } from "./modules/snaps/routes.js";
import { stickerRoutes } from "./modules/stickers/routes.js";
import { linkRoutes } from "./modules/links/routes.js";
import { presenceRoutes } from "./modules/presence/routes.js";
import { notificationRoutes } from "./modules/notifications/routes.js";
import { callRoutes } from "./modules/calls/routes.js";
import { cryptoRoutes } from "./modules/crypto/routes.js";
import { privacyRoutes } from "./modules/privacy/routes.js";
import { blockRoutes } from "./modules/blocks/routes.js";
import { reportRoutes } from "./modules/reports/routes.js";
import { healthRoutes } from "./modules/health/routes.js";
import { adminRoutes } from "./modules/admin/routes.js";
import { wsRoutes } from "./ws/routes.js";
import { hub } from "./ws/hub.js";
import { AppError } from "@quepii/shared";
import { sendError } from "./shared/errors.js";
import { maintenanceGate } from "./middleware/maintenance.js";
import { metrics } from "./infrastructure/observability/metrics.js";
import { categorizeErrorCode } from "./infrastructure/observability/error-taxonomy.js";

async function bootstrap() {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      // Never log secrets / ciphertext bodies (Module 29).
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers.cookie",
          "req.headers['set-cookie']",
          "res.headers['set-cookie']",
          "body.password",
          "body.current_password",
          "body.new_password",
          "body.refresh_token",
          "body.access_token",
          "body.token",
          "body.ciphertext",
          "body.protocol_header",
          "body.credential",
        ],
        censor: "[REDACTED]",
      },
    },
    genReqId: (req) => {
      const existing = req.headers["x-request-id"];
      return typeof existing === "string" && existing.length > 0 ? existing : randomUUID();
    },
    trustProxy: true,
    bodyLimit: 105 * 1024 * 1024,
  });

  // Ciphertext blob uploads (never logged as JSON)
  app.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer" },
    (_req, body, done) => {
      done(null, body);
    },
  );

  await app.register(helmet, {
    global: true,
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: env.corsOrigins,
    credentials: true,
  });

  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW_MS,
  });

  await app.register(websocket);

  app.addHook("preHandler", maintenanceGate);

  app.addHook("onRequest", async () => {
    metrics.requestStarted();
  });

  app.addHook("onResponse", async (request, reply) => {
    const route = request.routeOptions?.url ?? request.url;
    const durationMs = typeof reply.elapsedTime === "number" ? reply.elapsedTime : 0;
    metrics.requestFinished(route, request.method, reply.statusCode, durationMs);
    if (reply.statusCode >= 400) {
      metrics.recordOpsError(categorizeErrorCode(undefined, reply.statusCode));
    }
    if (reply.statusCode === 429) metrics.recordAuth("rate_limit");
  });

  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("X-Request-ID", request.id);
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "no-referrer");
    // Sensitive API responses must not be cached by shared proxies/browsers.
    if (!reply.getHeader("cache-control")) {
      reply.header("Cache-Control", "no-store");
    }
    return payload;
  });

  app.setErrorHandler((err, request, reply) => {
    if (err instanceof AppError) {
      metrics.recordOpsError(categorizeErrorCode(err.code, err.statusCode));
      return sendError(reply, request, err);
    }
    metrics.recordOpsError(categorizeErrorCode(undefined, 500));
    return sendError(reply, request, err);
  });

  await app.register(healthRoutes);
  await app.register(adminRoutes);
  await app.register(authRoutes);
  await app.register(userRoutes);
  await app.register(deviceRoutes);
  await app.register(connectionRoutes);
  await app.register(messageRoutes);
  await app.register(mediaRoutes);
  await app.register(snapRoutes);
  await app.register(stickerRoutes);
  await app.register(linkRoutes);
  await app.register(presenceRoutes);
  await app.register(notificationRoutes);
  await app.register(callRoutes);
  await app.register(cryptoRoutes);
  await app.register(privacyRoutes);
  await app.register(blockRoutes);
  await app.register(reportRoutes);
  await app.register(wsRoutes);

  await connectRedis();
  await hub.start();

  const port = Number(process.env.PORT ?? 3001);
  await app.listen({ port, host: "0.0.0.0" });
  app.log.info(
    {
      secrets_provider: secretsProviderMode(),
      media_storage: env.MEDIA_STORAGE,
    },
    `Quepii API listening on :${port}`,
  );

  const shutdown = async () => {
    await hub.stop();
    await app.close();
    await pool.end();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});

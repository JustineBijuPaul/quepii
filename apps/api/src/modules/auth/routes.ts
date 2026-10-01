import type { FastifyInstance } from "fastify";
import { loginSchema, refreshSchema, registerSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import {
  loginUser,
  logoutAllSessions,
  logoutSession,
  refreshSession,
  registerUser,
} from "./service.js";

export async function authRoutes(app: FastifyInstance) {
  app.post("/v1/auth/register", async (request, reply) => {
    try {
      const body = registerSchema.parse(request.body);
      const result = await registerUser(body);
      return reply.status(201).send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/auth/login", async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      const result = await loginUser(body, {
        ip: request.ip,
        userAgent: request.headers["user-agent"],
      });
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/auth/refresh", async (request, reply) => {
    try {
      const body = refreshSchema.parse(request.body);
      const result = await refreshSession(body.refresh_token);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/auth/logout", { preHandler: requireAuth }, async (request, reply) => {
    try {
      await logoutSession(request.auth!.sessionId);
      return reply.send({ ok: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/auth/logout-all", { preHandler: requireAuth }, async (request, reply) => {
    try {
      await logoutAllSessions(request.auth!.userId);
      return reply.send({ ok: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

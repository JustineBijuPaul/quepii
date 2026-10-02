import type { FastifyInstance } from "fastify";
import {
  changePasswordSchema,
  confirmEmailVerificationSchema,
  confirmPasswordResetSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  requestEmailVerificationSchema,
  requestPasswordResetSchema,
} from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { env } from "../../config/env.js";
import {
  changePassword,
  confirmEmailVerification,
  confirmPasswordReset,
  loginUser,
  logoutAllSessions,
  logoutSession,
  refreshSession,
  registerUser,
  requestEmailVerification,
  requestPasswordReset,
} from "./service.js";

const authRateLimit = {
  config: {
    rateLimit: {
      max: env.AUTH_RATE_LIMIT_MAX,
      timeWindow: env.AUTH_RATE_LIMIT_WINDOW_MS,
    },
  },
};

export async function authRoutes(app: FastifyInstance) {
  app.post("/v1/auth/register", authRateLimit, async (request, reply) => {
    try {
      const body = registerSchema.parse(request.body);
      const result = await registerUser(body);
      return reply.status(201).send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/auth/login", authRateLimit, async (request, reply) => {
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

  app.post("/v1/auth/refresh", authRateLimit, async (request, reply) => {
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

  app.post("/v1/auth/verify/request", authRateLimit, async (request, reply) => {
    try {
      const body = requestEmailVerificationSchema.parse(request.body);
      const result = await requestEmailVerification(body.email);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/auth/verify/confirm", authRateLimit, async (request, reply) => {
    try {
      const body = confirmEmailVerificationSchema.parse(request.body);
      const result = await confirmEmailVerification(body.email, body.code);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/auth/password/change", { preHandler: requireAuth, ...authRateLimit }, async (request, reply) => {
    try {
      const body = changePasswordSchema.parse(request.body);
      const result = await changePassword(
        request.auth!.userId,
        body,
        request.auth!.sessionId,
      );
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /** Module 72 — anti-enumeration password recovery request. */
  app.post("/v1/auth/password/forgot", authRateLimit, async (request, reply) => {
    try {
      const body = requestPasswordResetSchema.parse(request.body);
      const result = await requestPasswordReset(body.email, { ip: request.ip });
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /** Module 72 — single-use token → new password + session revocation. */
  app.post("/v1/auth/password/reset", authRateLimit, async (request, reply) => {
    try {
      const body = confirmPasswordResetSchema.parse(request.body);
      const result = await confirmPasswordReset(body);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

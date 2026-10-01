import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import { requireAdmin, requirePermission } from "./auth.js";
import {
  adminLogin,
  adminLogout,
  adminRevokeDevice,
  adminStepUp,
  ensureBootstrapAdmin,
  getAccountMetadata,
  getOpsDashboard,
  listAuditEvents,
  listFeatureFlags,
  listSecurityEventsAdmin,
  restoreAccount,
  setFeatureFlag,
  setMaintenanceMode,
  suspendAccount,
} from "./service.js";

const loginSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(128),
});

const stepUpSchema = z.object({
  password: z.string().min(1).max(128),
});

const maintenanceSchema = z.object({
  enabled: z.boolean(),
  message: z.string().max(500).default("Quepii is undergoing maintenance."),
});

const flagSchema = z.object({
  enabled: z.boolean(),
});

export async function adminRoutes(app: FastifyInstance) {
  await ensureBootstrapAdmin();

  app.post("/v1/admin/auth/login", {
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
  }, async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      return reply.send(await adminLogin(body.email, body.password));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post(
    "/v1/admin/auth/step-up",
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      try {
        const body = stepUpSchema.parse(request.body);
        return reply.send(
          await adminStepUp(request.admin!.adminId, request.admin!.sessionId, body.password),
        );
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.post("/v1/admin/auth/logout", { preHandler: [requireAdmin] }, async (request, reply) => {
    try {
      return reply.send(await adminLogout(request.admin!.sessionId, request.admin!.adminId));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get(
    "/v1/admin/ops/dashboard",
    { preHandler: [requireAdmin, requirePermission("ops:read")] },
    async (request, reply) => {
      try {
        return reply.send(await getOpsDashboard());
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.get(
    "/v1/admin/security/events",
    { preHandler: [requireAdmin, requirePermission("security:read")] },
    async (request, reply) => {
      try {
        const q = request.query as { limit?: string };
        return reply.send(await listSecurityEventsAdmin(q.limit ? Number(q.limit) : 50));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.get(
    "/v1/admin/audit/events",
    { preHandler: [requireAdmin, requirePermission("audit:read")] },
    async (request, reply) => {
      try {
        const q = request.query as { limit?: string };
        return reply.send(await listAuditEvents(q.limit ? Number(q.limit) : 50));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.get(
    "/v1/admin/accounts/:userId",
    { preHandler: [requireAdmin, requirePermission("account:read")] },
    async (request, reply) => {
      try {
        const userId = parseUuidParam((request.params as { userId: string }).userId, "userId");
        return reply.send(await getAccountMetadata(userId));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.post(
    "/v1/admin/accounts/:userId/suspend",
    { preHandler: [requireAdmin, requirePermission("account:write")] },
    async (request, reply) => {
      try {
        const userId = parseUuidParam((request.params as { userId: string }).userId, "userId");
        return reply.send(await suspendAccount(request.admin!.adminId, userId, request.id));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.post(
    "/v1/admin/accounts/:userId/restore",
    { preHandler: [requireAdmin, requirePermission("account:write")] },
    async (request, reply) => {
      try {
        const userId = parseUuidParam((request.params as { userId: string }).userId, "userId");
        return reply.send(await restoreAccount(request.admin!.adminId, userId, request.id));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.post(
    "/v1/admin/devices/:deviceId/revoke",
    { preHandler: [requireAdmin, requirePermission("device:write")] },
    async (request, reply) => {
      try {
        const deviceId = parseUuidParam(
          (request.params as { deviceId: string }).deviceId,
          "deviceId",
        );
        return reply.send(await adminRevokeDevice(request.admin!.adminId, deviceId, request.id));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.get(
    "/v1/admin/feature-flags",
    { preHandler: [requireAdmin, requirePermission("flags:read")] },
    async (request, reply) => {
      try {
        return reply.send(await listFeatureFlags());
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.patch(
    "/v1/admin/feature-flags/:key",
    { preHandler: [requireAdmin, requirePermission("flags:write")] },
    async (request, reply) => {
      try {
        const key = z.string().min(1).max(64).parse((request.params as { key: string }).key);
        const body = flagSchema.parse(request.body);
        return reply.send(
          await setFeatureFlag(request.admin!.adminId, key, body.enabled, request.id),
        );
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.post(
    "/v1/admin/maintenance",
    { preHandler: [requireAdmin, requirePermission("maintenance:write")] },
    async (request, reply) => {
      try {
        const body = maintenanceSchema.parse(request.body);
        return reply.send(
          await setMaintenanceMode(
            request.admin!.adminId,
            body.enabled,
            body.message,
            request.id,
          ),
        );
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );
}

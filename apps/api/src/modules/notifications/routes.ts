import type { FastifyInstance } from "fastify";
import { registerPushDeviceSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import { registerPushToken, revokePushToken } from "./service.js";

export async function notificationRoutes(app: FastifyInstance) {
  app.post("/v1/notifications/devices", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = registerPushDeviceSchema.parse(request.body);
      const result = await registerPushToken(request.auth!, body);
      return reply.status(201).send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.delete("/v1/notifications/devices", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await revokePushToken(request.auth!);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.delete("/v1/notifications/devices/:deviceId", { preHandler: requireAuth }, async (request, reply) => {
    try {
      // Only allow deleting tokens for the authenticated current device.
      // Path deviceId must match auth device (prevents cross-device token wipe by IDOR).
      const deviceId = parseUuidParam((request.params as { deviceId: string }).deviceId, "deviceId");
      if (deviceId !== request.auth!.deviceId) {
        return reply.status(403).send({
          error: {
            code: "FORBIDDEN",
            message: "Not authorized.",
            requestId: request.id,
          },
        });
      }
      const result = await revokePushToken(request.auth!);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

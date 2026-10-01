import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { getPartnerPresence, setDevicePresence } from "./service.js";

const presenceUpdateSchema = z.object({
  state: z.enum(["online", "away", "offline", "in_call"]),
});

export async function presenceRoutes(app: FastifyInstance) {
  app.get("/v1/presence", { preHandler: requireAuth }, async (request, reply) => {
    try {
      return reply.send(await getPartnerPresence(request.auth!.userId));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/presence", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = presenceUpdateSchema.parse(request.body);
      const state = await setDevicePresence(
        request.auth!.userId,
        request.auth!.deviceId,
        body.state,
      );
      return reply.send({ state });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

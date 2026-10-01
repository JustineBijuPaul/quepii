import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import { blockUser, listBlocks, unblockUser } from "./service.js";

const blockBodySchema = z.object({
  user_id: z.string().uuid(),
});

export async function blockRoutes(app: FastifyInstance) {
  app.get("/v1/blocks", { preHandler: requireAuth }, async (request, reply) => {
    try {
      return reply.send(await listBlocks(request.auth!.userId));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/blocks", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = blockBodySchema.parse(request.body);
      const result = await blockUser(request.auth!, body.user_id);
      return reply.status(201).send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.delete("/v1/blocks/:userId", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const userId = parseUuidParam((request.params as { userId: string }).userId, "userId");
      return reply.send(await unblockUser(request.auth!, userId));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

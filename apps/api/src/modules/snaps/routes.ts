import type { FastifyInstance } from "fastify";
import { createSnapSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import { createSnap, deleteSnap, listSnaps, openSnap } from "./service.js";

export async function snapRoutes(app: FastifyInstance) {
  app.post("/v1/snaps", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = createSnapSchema.parse(request.body);
      const snap = await createSnap(request.auth!, body);
      return reply.status(201).send(snap);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/snaps", { preHandler: requireAuth }, async (request, reply) => {
    try {
      return reply.send(await listSnaps(request.auth!));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/snaps/:snapId/open", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const snapId = parseUuidParam((request.params as { snapId: string }).snapId, "snapId");
      const result = await openSnap(request.auth!, snapId);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/snaps/:snapId/ack", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const snapId = parseUuidParam((request.params as { snapId: string }).snapId, "snapId");
      // Ack is an alias for open for API_SPEC compatibility (marks viewed).
      const result = await openSnap(request.auth!, snapId);
      return reply.send({ ...result, acked: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.delete("/v1/snaps/:snapId", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const snapId = parseUuidParam((request.params as { snapId: string }).snapId, "snapId");
      return reply.send(await deleteSnap(request.auth!, snapId));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

import type { FastifyInstance } from "fastify";
import { createReportSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { createReport } from "./service.js";

export async function reportRoutes(app: FastifyInstance) {
  app.post("/v1/reports", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = createReportSchema.parse(request.body);
      const result = await createReport(request.auth!, body);
      return reply.status(201).send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

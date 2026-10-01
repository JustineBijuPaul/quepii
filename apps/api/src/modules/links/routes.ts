import type { FastifyInstance } from "fastify";
import { AppError, ErrorCodes, parseSocialLink, toSafeLinkCard } from "@quepii/shared";
import { linkPreviewSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";

/**
 * Link preview endpoint does NOT fetch remote HTML by default.
 * It validates/normalizes the URL and returns safe card metadata.
 * Private conversation URLs stay in E2EE ciphertext; this is optional assist.
 */
export async function linkRoutes(app: FastifyInstance) {
  app.post("/v1/link-preview", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = linkPreviewSchema.parse(request.body);
      const parsed = parseSocialLink(body.url);
      if (!parsed.ok) {
        throw new AppError(ErrorCodes.LINK_INVALID, parsed.reason, 400);
      }
      return reply.send({
        ...toSafeLinkCard(parsed),
        // Explicitly no remote fetch — avoids SSRF / privacy leakage of partner URLs.
        fetch_mode: "local_only",
        thumbnail_url: null,
        description: null,
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

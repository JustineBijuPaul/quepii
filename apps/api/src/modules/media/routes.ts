import type { FastifyInstance } from "fastify";
import {
  completeMediaUploadSchema,
  createMediaUploadSchema,
  linkMessageMediaSchema,
} from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import {
  completeUpload,
  createUploadSession,
  deleteMedia,
  getMediaDownload,
  linkMessageMedia,
  putMediaContent,
  streamMediaContent,
} from "./service.js";

export async function mediaRoutes(app: FastifyInstance) {
  app.post("/v1/media/upload-session", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = createMediaUploadSchema.parse(request.body);
      const session = await createUploadSession(request.auth!, body);
      return reply.status(201).send(session);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/media/complete", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = completeMediaUploadSchema.parse(request.body);
      const result = await completeUpload(request.auth!, body);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.put("/v1/media/:mediaId/content", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const mediaId = parseUuidParam((request.params as { mediaId: string }).mediaId, "mediaId");
      const body = Buffer.isBuffer(request.body)
        ? request.body
        : Buffer.from(request.body as ArrayBuffer);
      const result = await putMediaContent(request.auth!, mediaId, body);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/media/:mediaId", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const mediaId = parseUuidParam((request.params as { mediaId: string }).mediaId, "mediaId");
      const result = await getMediaDownload(request.auth!, mediaId);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/media/:mediaId/content", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const mediaId = parseUuidParam((request.params as { mediaId: string }).mediaId, "mediaId");
      const { body } = await streamMediaContent(request.auth!, mediaId);
      return reply
        .header("Content-Type", "application/octet-stream")
        .header("X-Content-Type-Options", "nosniff")
        .send(body);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.delete("/v1/media/:mediaId", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const mediaId = parseUuidParam((request.params as { mediaId: string }).mediaId, "mediaId");
      const result = await deleteMedia(request.auth!, mediaId);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/media/link-message", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = linkMessageMediaSchema.parse(request.body);
      const result = await linkMessageMedia(body.message_id, body.media_id, request.auth!.userId);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

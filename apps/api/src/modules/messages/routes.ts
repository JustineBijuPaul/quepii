import type { FastifyInstance } from "fastify";
import { deliveryUpdateSchema, sendMessageSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import {
  sendEncryptedMessage,
  syncAll,
  syncMessages,
  updateDelivery,
} from "./service.js";
import { hub } from "../../ws/hub.js";
import { notifyUserDevices } from "../notifications/service.js";

export async function messageRoutes(app: FastifyInstance) {
  app.post("/v1/messages", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = sendMessageSchema.parse(request.body);
      const idempotencyKey = request.headers["idempotency-key"];
      const result = await sendEncryptedMessage(
        request.auth!,
        body,
        typeof idempotencyKey === "string" ? idempotencyKey : undefined,
      );

      if (!result.duplicate) {
        hub.publishToUserDevices(body.recipient_device_id, {
          type: "message.new",
          ts: new Date().toISOString(),
          payload: {
            message_id: result.message_id,
            conversation_id: body.conversation_id,
          },
        });
        // Minimal push — never includes plaintext body / URL / media.
        if (result.recipient_user_id && result.recipient_user_id !== request.auth!.userId) {
          void notifyUserDevices(result.recipient_user_id, {
            type: "NEW_MESSAGE",
            conversation_id: body.conversation_id,
            message_id: result.message_id,
          });
        }
      }

      return reply.status(result.duplicate ? 200 : 201).send({
        message_id: result.message_id,
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/sync", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const query = request.query as { cursor?: string; limit?: string };
      const result = await syncAll(
        request.auth!,
        query.cursor,
        query.limit ? Number(query.limit) : 50,
      );
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/conversations/:conversationId/messages", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { conversationId } = request.params as { conversationId: string };
      const query = request.query as { cursor?: string; limit?: string };
      const result = await syncMessages(
        request.auth!,
        conversationId,
        query.cursor,
        query.limit ? Number(query.limit) : 50,
      );
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/conversations/:conversationId/sync", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { conversationId } = request.params as { conversationId: string };
      const query = request.query as { cursor?: string; limit?: string };
      const result = await syncMessages(
        request.auth!,
        conversationId,
        query.cursor,
        query.limit ? Number(query.limit) : 50,
      );
      return reply.send({
        items: result.items,
        next_cursor: result.next_cursor,
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/messages/:messageId/delivery", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { messageId } = request.params as { messageId: string };
      const body = deliveryUpdateSchema.parse(request.body);
      const result = await updateDelivery(request.auth!, messageId, body.status);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/messages/:messageId/ack", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { messageId } = request.params as { messageId: string };
      const raw =
        request.body && typeof request.body === "object" ? request.body : { status: "delivered" };
      const body = deliveryUpdateSchema.parse(raw);
      const result = await updateDelivery(request.auth!, messageId, body.status);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

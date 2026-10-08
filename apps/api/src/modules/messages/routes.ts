import type { FastifyInstance } from "fastify";
import { deliveryUpdateSchema, sendMessageSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import {
  sendEncryptedMessage,
  syncAll,
  syncMessages,
  updateDelivery,
} from "./service.js";
import { wsEnvelope } from "@quepii/protocol";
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
        const event = wsEnvelope("message.new", {
          message_id: result.message_id,
          conversation_id: body.conversation_id,
        });
        if (result.recipient_user_id) {
          hub.publishToDevice(result.recipient_user_id, body.recipient_device_id, event);
        } else {
          hub.publishToUserDevices(body.recipient_device_id, event);
        }
        // Minimal push — never includes plaintext body / URL / media.
        if (result.recipient_user_id && result.recipient_user_id !== request.auth!.userId) {
          void notifyUserDevices(result.recipient_user_id, {
            type: body.message_type === "snap" ? "SNAP_RECEIVED" : "NEW_MESSAGE",
            conversation_id: body.conversation_id,
            message_id: result.message_id,
            content_hint:
              body.message_type === "voice_note"
                ? "voice_note"
                : body.message_type === "snap"
                  ? "snap"
                  : undefined,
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
      const conversationId = parseUuidParam(
        (request.params as { conversationId: string }).conversationId,
        "conversationId",
      );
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
      const conversationId = parseUuidParam(
        (request.params as { conversationId: string }).conversationId,
        "conversationId",
      );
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
      const messageId = parseUuidParam(
        (request.params as { messageId: string }).messageId,
        "messageId",
      );
      const body = deliveryUpdateSchema.parse(request.body);
      const result = await updateDelivery(request.auth!, messageId, body.status);
      if (result.updated && result.partner_user_id) {
        hub.publishToUser(
          result.partner_user_id,
          wsEnvelope(body.status === "read" ? "message.read" : "message.delivered", {
            message_id: messageId,
            conversation_id: result.conversation_id,
          }),
        );
      }
      return reply.send({ updated: result.updated, status: result.status });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/messages/:messageId/ack", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const messageId = parseUuidParam(
        (request.params as { messageId: string }).messageId,
        "messageId",
      );
      const raw =
        request.body && typeof request.body === "object" ? request.body : { status: "delivered" };
      const body = deliveryUpdateSchema.parse(raw);
      const result = await updateDelivery(request.auth!, messageId, body.status);
      if (result.updated && result.partner_user_id) {
        hub.publishToUser(
          result.partner_user_id,
          wsEnvelope(body.status === "read" ? "message.read" : "message.delivered", {
            message_id: messageId,
            conversation_id: result.conversation_id,
          }),
        );
      }
      return reply.send({ updated: result.updated, status: result.status });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

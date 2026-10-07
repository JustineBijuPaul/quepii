import type { FastifyInstance } from "fastify";
import { decideInviteSchema, redeemInviteSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import {
  approveInvitation,
  cancelActiveInvitations,
  createInvitation,
  disconnectConnection,
  getActiveConnection,
  listPartnerDevices,
  redeemInvitation,
  rejectInvitation,
} from "./service.js";

export async function connectionRoutes(app: FastifyInstance) {
  app.get("/v1/connection", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const connection = await getActiveConnection(request.auth!.userId);
      return reply.send(connection);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/connection/devices", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const devices = await listPartnerDevices(request.auth!.userId);
      return reply.send(devices);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/connection/invite", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const invite = await createInvitation(request.auth!.userId);
      return reply.status(201).send(invite);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/connection/invite/cancel", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await cancelActiveInvitations(request.auth!.userId);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /** Partner requests to join — creator must still approve. */
  app.post("/v1/connection/redeem", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = redeemInviteSchema.parse(request.body);
      const pending = await redeemInvitation(request.auth!.userId, body.token);
      return reply.status(201).send(pending);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /** Creator approves a pending connection request. */
  app.post("/v1/connection/accept", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = decideInviteSchema.parse(request.body);
      const connection = await approveInvitation(request.auth!.userId, body.invitation_id);
      return reply.status(201).send(connection);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /** Creator rejects a pending connection request. */
  app.post("/v1/connection/reject", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = decideInviteSchema.parse(request.body);
      const result = await rejectInvitation(request.auth!.userId, body.invitation_id);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/connection/disconnect", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await disconnectConnection(request.auth!.userId);
      return reply.send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

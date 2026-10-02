import type { FastifyInstance } from "fastify";
import { callIceSchema, callSdpSchema, createCallSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import { env } from "../../config/env.js";
import {
  createCall,
  getTurnCredentials,
  listRecentCalls,
  signalCall,
} from "./service.js";

const turnCredentialRateLimit = {
  config: {
    rateLimit: {
      max: env.TURN_CREDENTIAL_RATE_LIMIT_MAX,
      timeWindow: env.TURN_CREDENTIAL_RATE_LIMIT_WINDOW_MS,
    },
  },
};

export async function callRoutes(app: FastifyInstance) {
  app.post("/v1/calls", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = createCallSchema.parse(request.body);
      const result = await createCall(request.auth!, body);
      return reply.status(201).send(result);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/calls", { preHandler: requireAuth }, async (request, reply) => {
    try {
      return reply.send(await listRecentCalls(request.auth!));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get(
    "/v1/calls/turn-credentials",
    { preHandler: requireAuth, ...turnCredentialRateLimit },
    async (request, reply) => {
      try {
        return reply.send(await getTurnCredentials(request.auth!));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  /** Alias matching calling credential contract (POST) — same auth + abuse controls. */
  app.post(
    "/v1/calls/turn-credentials",
    { preHandler: requireAuth, ...turnCredentialRateLimit },
    async (request, reply) => {
      try {
        return reply.send(await getTurnCredentials(request.auth!));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.post("/v1/calls/:callId/offer", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const callId = parseUuidParam((request.params as { callId: string }).callId, "callId");
      const body = callSdpSchema.parse(request.body);
      return reply.send(await signalCall(request.auth!, callId, "offer", { sdp: body.sdp }));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/calls/:callId/answer", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const callId = parseUuidParam((request.params as { callId: string }).callId, "callId");
      const body = callSdpSchema.parse(request.body);
      return reply.send(await signalCall(request.auth!, callId, "answer", { sdp: body.sdp }));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/calls/:callId/ice", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const callId = parseUuidParam((request.params as { callId: string }).callId, "callId");
      const body = callIceSchema.parse(request.body);
      return reply.send(
        await signalCall(request.auth!, callId, "ice", {
          candidate: body.candidate,
          sdp_mid: body.sdp_mid,
          sdp_m_line_index: body.sdp_m_line_index,
        }),
      );
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/calls/:callId/end", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const callId = parseUuidParam((request.params as { callId: string }).callId, "callId");
      return reply.send(await signalCall(request.auth!, callId, "end", {}));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/calls/:callId/reject", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const callId = parseUuidParam((request.params as { callId: string }).callId, "callId");
      return reply.send(await signalCall(request.auth!, callId, "reject", {}));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

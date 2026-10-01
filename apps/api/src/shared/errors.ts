import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError, ErrorCodes } from "@quepii/shared";
import { ZodError } from "zod";
import { env } from "../config/env.js";

/**
 * Stable API error contract. Never expose stack traces, SQL, secrets, or
 * crypto internals. Validation field details are omitted in production-like envs.
 */
export function sendError(
  reply: FastifyReply,
  request: FastifyRequest,
  err: unknown,
): FastifyReply {
  const exposeDetails = !env.isProductionLike;

  if (err instanceof ZodError) {
    return reply.status(400).send({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: "The request could not be validated.",
        requestId: request.id,
        ...(exposeDetails ? { details: err.flatten() } : {}),
      },
    });
  }

  if (err instanceof AppError) {
    return reply.status(err.statusCode).send({
      error: {
        code: err.code,
        message: err.message,
        requestId: request.id,
        ...(exposeDetails && err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  const maybe = err as { statusCode?: number; message?: string };
  if (maybe?.statusCode === 429) {
    return reply.status(429).send({
      error: {
        code: ErrorCodes.RATE_LIMITED,
        message: "Too many requests. Please retry later.",
        requestId: request.id,
      },
    });
  }

  request.log.error({ err: { name: (err as Error)?.name, message: (err as Error)?.message } }, "unhandled error");
  return reply.status(500).send({
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message: "An unexpected error occurred.",
      requestId: request.id,
    },
  });
}

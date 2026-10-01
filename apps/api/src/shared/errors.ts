import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError, ErrorCodes } from "@quepii/shared";
import { ZodError } from "zod";

export function sendError(
  reply: FastifyReply,
  request: FastifyRequest,
  err: unknown,
): FastifyReply {
  if (err instanceof ZodError) {
    return reply.status(400).send({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: "The request could not be validated.",
        requestId: request.id,
        details: err.flatten(),
      },
    });
  }

  if (err instanceof AppError) {
    return reply.status(err.statusCode).send({
      error: {
        code: err.code,
        message: err.message,
        requestId: request.id,
        details: err.details,
      },
    });
  }

  request.log.error({ err }, "unhandled error");
  return reply.status(500).send({
    error: {
      code: ErrorCodes.INTERNAL_ERROR,
      message: "An unexpected error occurred.",
      requestId: request.id,
    },
  });
}

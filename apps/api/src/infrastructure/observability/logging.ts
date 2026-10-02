/**
 * Module 83 — structured log helper with automatic redaction.
 */

import type { FastifyBaseLogger } from "fastify";
import { redactForLog } from "./redact.js";

export type StructuredLogFields = {
  service?: string;
  environment?: string;
  instance_id?: string;
  request_id?: string;
  correlation_id?: string;
  event_id?: string;
  event_type?: string;
  duration_ms?: number;
  status?: string | number;
  error_code?: string;
  route?: string;
  method?: string;
  user_id?: string;
  device_id?: string;
  couple_id?: string;
  job_id?: string;
  connection_id?: string;
  [key: string]: unknown;
};

const SERVICE = process.env.SERVICE_NAME ?? "quepii-api";
const ENVIRONMENT = process.env.NODE_ENV ?? "development";
const INSTANCE_ID = process.env.INSTANCE_ID ?? process.env.HOSTNAME ?? "local";

export function structuredLog(
  logger: FastifyBaseLogger,
  level: "debug" | "info" | "warn" | "error" | "fatal",
  message: string,
  fields: StructuredLogFields = {},
): void {
  const payload = redactForLog({
    service: SERVICE,
    environment: ENVIRONMENT,
    instance_id: INSTANCE_ID,
    ...fields,
  }) as Record<string, unknown>;
  logger[level](payload, message);
}

import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError, ErrorCodes } from "@quepii/shared";
import { isMaintenanceEnabled } from "../modules/admin/service.js";

const ALLOW_PREFIXES = ["/health", "/ready", "/v1/health", "/v1/ready", "/v1/admin"];

/**
 * When maintenance mode is enabled, reject non-admin / non-health traffic.
 * Does not bypass authentication for admin routes.
 */
export async function maintenanceGate(request: FastifyRequest, _reply: FastifyReply) {
  const path = request.url.split("?")[0] ?? "";
  if (ALLOW_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) {
    return;
  }
  if (!(await isMaintenanceEnabled())) return;
  throw new AppError(
    ErrorCodes.MAINTENANCE_MODE,
    "Quepii is temporarily unavailable for maintenance.",
    503,
  );
}

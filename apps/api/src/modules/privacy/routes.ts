import type { FastifyInstance } from "fastify";
import { privacySettingsSchema } from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { pool } from "../../infrastructure/db.js";
import { sendError } from "../../shared/errors.js";

export async function privacyRoutes(app: FastifyInstance) {
  app.get("/v1/privacy/settings", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await pool.query(
        `SELECT read_receipts, typing_indicators, last_seen, online_status, media_auto_download
         FROM privacy_settings WHERE user_id = $1`,
        [request.auth!.userId],
      );
      // Safer default if settings missing (NO PRIVACY FALLBACK to maximum exposure)
      const row = result.rows[0] ?? {
        read_receipts: true,
        typing_indicators: true,
        last_seen: false,
        online_status: false,
        media_auto_download: false,
      };
      return reply.send(row);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.patch("/v1/privacy/settings", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = privacySettingsSchema.parse(request.body);
      const result = await pool.query(
        `UPDATE privacy_settings SET
           read_receipts = COALESCE($2, read_receipts),
           typing_indicators = COALESCE($3, typing_indicators),
           last_seen = COALESCE($4, last_seen),
           online_status = COALESCE($5, online_status),
           media_auto_download = COALESCE($6, media_auto_download),
           updated_at = now()
         WHERE user_id = $1
         RETURNING read_receipts, typing_indicators, last_seen, online_status, media_auto_download`,
        [
          request.auth!.userId,
          body.read_receipts ?? null,
          body.typing_indicators ?? null,
          body.last_seen ?? null,
          body.online_status ?? null,
          body.media_auto_download ?? null,
        ],
      );
      return reply.send(result.rows[0]);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

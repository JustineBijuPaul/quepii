import type { FastifyInstance } from "fastify";
import { updateMeSchema } from "@quepii/validation";
import { AppError, ErrorCodes, newId } from "@quepii/shared";
import { requireAuth } from "../../middleware/auth.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { sendError } from "../../shared/errors.js";
import { logoutAllSessions } from "../auth/service.js";
import { recordSecurityEvent } from "../security/events.js";

export async function userRoutes(app: FastifyInstance) {
  app.get("/v1/me", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await pool.query(
        `SELECT id, username, display_name, profile_media_id, created_at
         FROM users WHERE id = $1 AND deleted_at IS NULL`,
        [request.auth!.userId],
      );
      const user = result.rows[0];
      if (!user) throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "User not found.", 404);
      return reply.send({
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        profile_photo: user.profile_media_id ? { media_id: user.profile_media_id } : null,
        created_at: user.created_at.toISOString(),
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.patch("/v1/me", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = updateMeSchema.parse(request.body);
      const result = await pool.query(
        `UPDATE users
         SET display_name = COALESCE($2, display_name),
             username = COALESCE($3, username),
             updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING id, username, display_name, profile_media_id, created_at`,
        [request.auth!.userId, body.display_name ?? null, body.username ?? null],
      );
      const user = result.rows[0];
      return reply.send({
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        profile_photo: user.profile_media_id ? { media_id: user.profile_media_id } : null,
        created_at: user.created_at.toISOString(),
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /**
   * Account deletion: revoke access immediately, then schedule async cleanup.
   * Deletion must not depend on a successful frontend response.
   */
  app.delete("/v1/me", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const userId = request.auth!.userId;
      await withTransaction(async (client) => {
        await client.query(
          `UPDATE users SET status = 'pending_deletion', updated_at = now() WHERE id = $1`,
          [userId],
        );
        await client.query(
          `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
          [userId],
        );
        await client.query(
          `UPDATE devices SET status = 'revoked', revoked_at = now(), updated_at = now()
           WHERE user_id = $1 AND status = 'active'`,
          [userId],
        );
        await client.query(
          `INSERT INTO deletion_jobs (id, user_id, status, stage)
           VALUES ($1,$2,'pending','revoke_access')`,
          [newId(), userId],
        );
      });
      await logoutAllSessions(userId);
      await recordSecurityEvent(userId, request.auth!.deviceId, "account.deletion_started", {});
      return reply.send({ deletion_started: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

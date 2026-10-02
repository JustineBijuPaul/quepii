import type { FastifyInstance } from "fastify";
import type pg from "pg";
import {
  completeMediaUploadSchema,
  createAvatarUploadSchema,
  setAvatarSchema,
  updateMeSchema,
} from "@quepii/validation";
import { AppError, ErrorCodes, newId } from "@quepii/shared";
import { requireAuth } from "../../middleware/auth.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { env } from "../../config/env.js";
import { sendError } from "../../shared/errors.js";
import { logoutAllSessions } from "../auth/service.js";
import { recordSecurityEvent } from "../security/events.js";
import {
  clearUserAvatar,
  completeUpload,
  createAvatarUploadSession,
  putMediaContent,
  setUserAvatar,
} from "../media/service.js";
import { parseUuidParam } from "../../shared/params.js";

const profileRateLimit = {
  config: {
    rateLimit: {
      max: Math.min(env.AUTH_RATE_LIMIT_MAX, 30),
      timeWindow: env.AUTH_RATE_LIMIT_WINDOW_MS,
    },
  },
};

function toPublicUser(user: {
  id: string;
  username: string | null;
  display_name: string | null;
  profile_media_id: string | null;
  email_verified_at: Date | null;
  created_at: Date;
}) {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    profile_photo: user.profile_media_id ? { media_id: user.profile_media_id } : null,
    email_verified: Boolean(user.email_verified_at),
    created_at: user.created_at.toISOString(),
  };
}

/**
 * Tear down active partner connection for a user being deleted.
 * Partner's active_connection_id is cleared; connection marked disconnected.
 */
async function disconnectActiveConnection(client: pg.PoolClient, userId: string) {
  const me = await client.query(
    `SELECT active_connection_id FROM users WHERE id = $1 FOR UPDATE`,
    [userId],
  );
  const connectionId = me.rows[0]?.active_connection_id as string | undefined;
  if (!connectionId) return;

  await client.query(
    `UPDATE connections
     SET status = 'disconnected', disconnected_at = now(), updated_at = now()
     WHERE id = $1 AND status = 'connected'`,
    [connectionId],
  );
  await client.query(
    `UPDATE connection_members SET is_active = false
     WHERE connection_id = $1 AND is_active = true`,
    [connectionId],
  );
  await client.query(
    `UPDATE users SET active_connection_id = NULL, updated_at = now()
     WHERE active_connection_id = $1`,
    [connectionId],
  );
}

export async function userRoutes(app: FastifyInstance) {
  app.get("/v1/me", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await pool.query(
        `SELECT id, username, display_name, profile_media_id, email_verified_at, created_at
         FROM users WHERE id = $1 AND deleted_at IS NULL`,
        [request.auth!.userId],
      );
      const user = result.rows[0];
      if (!user) throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "User not found.", 404);
      return reply.send(toPublicUser(user));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.patch("/v1/me", { preHandler: requireAuth, ...profileRateLimit }, async (request, reply) => {
    try {
      // Explicit DTO only — mass assignment of role/status/verified is impossible.
      const body = updateMeSchema.parse(request.body);
      const result = await pool.query(
        `UPDATE users
         SET display_name = COALESCE($2, display_name),
             username = COALESCE($3, username),
             updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL AND status = 'active'
         RETURNING id, username, display_name, profile_media_id, email_verified_at, created_at`,
        [request.auth!.userId, body.display_name ?? null, body.username ?? null],
      );
      const user = result.rows[0];
      if (!user) throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "User not found.", 404);
      await recordSecurityEvent(request.auth!.userId, request.auth!.deviceId, "account.profile_updated", {});
      return reply.send(toPublicUser(user));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /** Alias for profile contract (Module 73). */
  app.get("/v1/me/profile", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await pool.query(
        `SELECT id, username, display_name, profile_media_id, email_verified_at, created_at
         FROM users WHERE id = $1 AND deleted_at IS NULL`,
        [request.auth!.userId],
      );
      const user = result.rows[0];
      if (!user) throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "User not found.", 404);
      return reply.send(toPublicUser(user));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.patch("/v1/me/profile", { preHandler: requireAuth, ...profileRateLimit }, async (request, reply) => {
    try {
      const body = updateMeSchema.parse(request.body);
      const result = await pool.query(
        `UPDATE users
         SET display_name = COALESCE($2, display_name),
             username = COALESCE($3, username),
             updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL AND status = 'active'
         RETURNING id, username, display_name, profile_media_id, email_verified_at, created_at`,
        [request.auth!.userId, body.display_name ?? null, body.username ?? null],
      );
      const user = result.rows[0];
      if (!user) throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "User not found.", 404);
      await recordSecurityEvent(request.auth!.userId, request.auth!.deviceId, "account.profile_updated", {});
      return reply.send(toPublicUser(user));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post(
    "/v1/me/avatar/upload-session",
    { preHandler: requireAuth, ...profileRateLimit },
    async (request, reply) => {
      try {
        const body = createAvatarUploadSchema.parse(request.body);
        return reply.status(201).send(await createAvatarUploadSession(request.auth!, body));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.put(
    "/v1/me/avatar/:mediaId/content",
    { preHandler: requireAuth, ...profileRateLimit },
    async (request, reply) => {
      try {
        const mediaId = parseUuidParam(
          (request.params as { mediaId: string }).mediaId,
          "mediaId",
        );
        const body = request.body;
        if (!Buffer.isBuffer(body)) {
          throw new AppError(ErrorCodes.VALIDATION_ERROR, "Expected octet-stream body.", 400);
        }
        return reply.send(await putMediaContent(request.auth!, mediaId, body));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.post(
    "/v1/me/avatar/complete",
    { preHandler: requireAuth, ...profileRateLimit },
    async (request, reply) => {
      try {
        const body = completeMediaUploadSchema.parse(request.body);
        const completed = await completeUpload(request.auth!, body);
        const associated = await setUserAvatar(request.auth!, completed.media_id);
        return reply.send({ ...completed, ...associated });
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.put(
    "/v1/me/avatar",
    { preHandler: requireAuth, ...profileRateLimit },
    async (request, reply) => {
      try {
        const body = setAvatarSchema.parse(request.body);
        return reply.send(await setUserAvatar(request.auth!, body.media_id));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  app.delete(
    "/v1/me/avatar",
    { preHandler: requireAuth, ...profileRateLimit },
    async (request, reply) => {
      try {
        return reply.send(await clearUserAvatar(request.auth!));
      } catch (err) {
        return sendError(reply, request, err);
      }
    },
  );

  /**
   * Account deletion: revoke access immediately, disconnect partner, schedule async cleanup.
   * Deletion must not depend on a successful frontend response.
   */
  app.delete("/v1/me", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const userId = request.auth!.userId;
      await withTransaction(async (client) => {
        await disconnectActiveConnection(client, userId);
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
      return reply.send({
        deletion_started: true,
        note: "Access revoked immediately. Residual data cleanup proceeds asynchronously; backup retention may apply per PRIVACY_MODEL.",
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

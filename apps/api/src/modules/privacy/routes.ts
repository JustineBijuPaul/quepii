import type { FastifyInstance } from "fastify";
import {
  notificationPreferencesSchema,
  privacySettingsSchema,
  securitySettingsSchema,
} from "@quepii/validation";
import { requireAuth } from "../../middleware/auth.js";
import { pool } from "../../infrastructure/db.js";
import { sendError } from "../../shared/errors.js";
import { listOwnSecurityEvents, recordSecurityEvent } from "../security/events.js";
import { recordAuditEvent } from "../security/audit.js";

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

  app.get("/v1/notification/preferences", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await pool.query(
        `SELECT show_preview, push_enabled, privacy_mode FROM notification_preferences WHERE user_id = $1`,
        [request.auth!.userId],
      );
      const row = result.rows[0] ?? {
        show_preview: false,
        push_enabled: true,
        privacy_mode: "generic",
      };
      return reply.send(row);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.patch("/v1/notification/preferences", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = notificationPreferencesSchema.parse(request.body);
      const result = await pool.query(
        `UPDATE notification_preferences SET
           show_preview = COALESCE($2, show_preview),
           push_enabled = COALESCE($3, push_enabled),
           privacy_mode = COALESCE($4, privacy_mode),
           updated_at = now()
         WHERE user_id = $1
         RETURNING show_preview, push_enabled, privacy_mode`,
        [
          request.auth!.userId,
          body.show_preview ?? null,
          body.push_enabled ?? null,
          body.privacy_mode ?? null,
        ],
      );
      return reply.send(result.rows[0]);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/security/settings", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await pool.query(
        `SELECT app_lock_enabled, biometric_unlock_enabled, screenshot_protection,
                auto_lock_timeout_seconds, lock_on_background
         FROM security_settings WHERE user_id = $1`,
        [request.auth!.userId],
      );
      const row = result.rows[0] ?? {
        app_lock_enabled: false,
        biometric_unlock_enabled: false,
        screenshot_protection: false,
        auto_lock_timeout_seconds: 60,
        lock_on_background: true,
      };
      return reply.send(row);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.patch("/v1/security/settings", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = securitySettingsSchema.parse(request.body);
      const result = await pool.query(
        `UPDATE security_settings SET
           app_lock_enabled = COALESCE($2, app_lock_enabled),
           biometric_unlock_enabled = COALESCE($3, biometric_unlock_enabled),
           screenshot_protection = COALESCE($4, screenshot_protection),
           auto_lock_timeout_seconds = COALESCE($5, auto_lock_timeout_seconds),
           lock_on_background = COALESCE($6, lock_on_background),
           updated_at = now()
         WHERE user_id = $1
         RETURNING app_lock_enabled, biometric_unlock_enabled, screenshot_protection,
                   auto_lock_timeout_seconds, lock_on_background`,
        [
          request.auth!.userId,
          body.app_lock_enabled ?? null,
          body.biometric_unlock_enabled ?? null,
          body.screenshot_protection ?? null,
          body.auto_lock_timeout_seconds ?? null,
          body.lock_on_background ?? null,
        ],
      );
      await recordSecurityEvent(
        request.auth!.userId,
        request.auth!.deviceId,
        "account.security_settings_updated",
        {},
      );
      await recordAuditEvent({
        actorUserId: request.auth!.userId,
        actorDeviceId: request.auth!.deviceId,
        action: "security.settings_updated",
        resourceType: "security_settings",
        resourceId: request.auth!.userId,
        requestId: request.id,
      });
      return reply.send(result.rows[0]);
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/security/events", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const query = request.query as { limit?: string };
      const limit = query.limit ? Number(query.limit) : 50;
      return reply.send(await listOwnSecurityEvents(request.auth!.userId, limit));
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

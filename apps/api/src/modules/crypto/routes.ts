import type { FastifyInstance } from "fastify";
import { uploadPrekeysSchema } from "@quepii/validation";
import { AppError, ErrorCodes, newId } from "@quepii/shared";
import { requireAuth } from "../../middleware/auth.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import { decodeKeyMaterial } from "../../shared/crypto-util.js";
import { recordSecurityEvent } from "../security/events.js";

export async function cryptoRoutes(app: FastifyInstance) {
  app.post("/v1/crypto/prekeys", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = uploadPrekeysSchema.parse(request.body);
      const deviceId = request.auth!.deviceId;

      await withTransaction(async (client) => {
        if (body.signed_pre_key) {
          await client.query(
            `UPDATE signed_prekeys SET retired_at = now()
             WHERE device_id = $1 AND retired_at IS NULL`,
            [deviceId],
          );
          await client.query(
            `INSERT INTO signed_prekeys (id, device_id, key_id, public_key, signature)
             VALUES ($1,$2,$3,$4,$5)`,
            [
              newId(),
              deviceId,
              body.signed_pre_key.key_id,
              decodeKeyMaterial(body.signed_pre_key.public_key),
              decodeKeyMaterial(body.signed_pre_key.signature),
            ],
          );
        }
        for (const opk of body.one_time_pre_keys ?? []) {
          await client.query(
            `INSERT INTO one_time_prekeys (id, device_id, key_id, public_key)
             VALUES ($1,$2,$3,$4)
             ON CONFLICT (device_id, key_id) DO NOTHING`,
            [newId(), deviceId, opk.key_id, decodeKeyMaterial(opk.public_key)],
          );
        }
      });

      return reply.send({ uploaded: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  /**
   * Returns public prekey bundle for a device. Consumes one OTP atomically.
   * Private keys are never accepted or returned.
   */
  app.get("/v1/crypto/prekeys/:deviceId", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const deviceId = parseUuidParam((request.params as { deviceId: string }).deviceId, "deviceId");

      const device = await pool.query(
        `SELECT d.id, d.user_id, d.identity_public_key, d.identity_key_algorithm, d.status,
                u.active_connection_id
         FROM devices d
         JOIN users u ON u.id = d.user_id
         WHERE d.id = $1`,
        [deviceId],
      );
      const target = device.rows[0];
      if (!target || target.status !== "active") {
        throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Device not found.", 404);
      }

      // Authorization: must be self or active partner
      if (target.user_id !== request.auth!.userId) {
        const me = await pool.query(
          `SELECT active_connection_id FROM users WHERE id = $1`,
          [request.auth!.userId],
        );
        if (
          !me.rows[0]?.active_connection_id ||
          me.rows[0].active_connection_id !== target.active_connection_id
        ) {
          throw new AppError(ErrorCodes.FORBIDDEN, "Not authorized to fetch this prekey bundle.", 403);
        }
      }

      const signed = await pool.query(
        `SELECT key_id, public_key, signature FROM signed_prekeys
         WHERE device_id = $1 AND retired_at IS NULL
         ORDER BY created_at DESC LIMIT 1`,
        [deviceId],
      );
      if (!signed.rows[0]) {
        throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Signed prekey unavailable.", 404);
      }

      const otp = await withTransaction(async (client) => {
        const row = await client.query(
          `UPDATE one_time_prekeys
           SET consumed_at = now()
           WHERE id = (
             SELECT id FROM one_time_prekeys
             WHERE device_id = $1 AND consumed_at IS NULL
             ORDER BY key_id ASC
             LIMIT 1
             FOR UPDATE SKIP LOCKED
           )
           RETURNING key_id, public_key`,
          [deviceId],
        );
        return row.rows[0] ?? null;
      });

      return reply.send({
        device_id: deviceId,
        identity_algorithm: target.identity_key_algorithm,
        identity_key: Buffer.from(target.identity_public_key).toString("base64url"),
        signed_pre_key: {
          id: signed.rows[0].key_id,
          public_key: Buffer.from(signed.rows[0].public_key).toString("base64url"),
          signature: Buffer.from(signed.rows[0].signature).toString("base64url"),
        },
        one_time_pre_key: otp
          ? {
              id: otp.key_id,
              public_key: Buffer.from(otp.public_key).toString("base64url"),
            }
          : null,
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/crypto/prekeys/rotate", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = uploadPrekeysSchema.parse(request.body);
      if (!body.signed_pre_key) {
        throw new AppError(ErrorCodes.VALIDATION_ERROR, "signed_pre_key is required for rotation.", 400);
      }
      await pool.query(
        `UPDATE signed_prekeys SET retired_at = now()
         WHERE device_id = $1 AND retired_at IS NULL`,
        [request.auth!.deviceId],
      );
      await pool.query(
        `INSERT INTO signed_prekeys (id, device_id, key_id, public_key, signature)
         VALUES ($1,$2,$3,$4,$5)`,
        [
          newId(),
          request.auth!.deviceId,
          body.signed_pre_key.key_id,
          decodeKeyMaterial(body.signed_pre_key.public_key),
          decodeKeyMaterial(body.signed_pre_key.signature),
        ],
      );
      await recordSecurityEvent(request.auth!.userId, request.auth!.deviceId, "crypto.prekey_rotated", {});
      return reply.send({ rotated: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

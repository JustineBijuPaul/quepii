import type { FastifyInstance } from "fastify";
import { registerDeviceSchema } from "@quepii/validation";
import { AppError, ErrorCodes, newId } from "@quepii/shared";
import { requireAuth } from "../../middleware/auth.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";
import { decodeKeyMaterial } from "../../shared/crypto-util.js";
import { recordSecurityEvent } from "../security/events.js";
import { hub } from "../../ws/hub.js";
import { recordAuditEvent } from "../security/audit.js";

export async function deviceRoutes(app: FastifyInstance) {
  app.get("/v1/devices", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const result = await pool.query(
        `SELECT id, platform, device_name, app_version, os_version,
                verification_status, status, last_seen_at, created_at
         FROM devices WHERE user_id = $1 ORDER BY created_at DESC`,
        [request.auth!.userId],
      );
      return reply.send({
        devices: result.rows.map((d) => ({
          id: d.id,
          platform: d.platform,
          device_name: d.device_name,
          app_version: d.app_version,
          os_version: d.os_version,
          verification_status: d.verification_status,
          status: d.status,
          last_seen_at: d.last_seen_at?.toISOString?.() ?? null,
          is_current: d.id === request.auth!.deviceId,
          created_at: d.created_at.toISOString(),
        })),
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/devices", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = registerDeviceSchema.parse(request.body);
      const deviceId = body.device_id ?? newId();
      const identityPublicKey = decodeKeyMaterial(body.identity_key.public_key);

      await withTransaction(async (client) => {
        await client.query(
          `INSERT INTO devices (
            id, user_id, platform, app_version, os_version, device_name,
            identity_key_algorithm, identity_public_key, verification_status, status, last_seen_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unverified','active', now())`,
          [
            deviceId,
            request.auth!.userId,
            body.platform,
            body.app_version ?? null,
            body.os_version ?? null,
            body.device_name ?? null,
            body.identity_key.algorithm,
            identityPublicKey,
          ],
        );
        await client.query(
          `INSERT INTO identity_keys (id, device_id, algorithm, public_key)
           VALUES ($1,$2,$3,$4)`,
          [newId(), deviceId, body.identity_key.algorithm, identityPublicKey],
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
        for (const opk of body.one_time_pre_keys ?? []) {
          await client.query(
            `INSERT INTO one_time_prekeys (id, device_id, key_id, public_key)
             VALUES ($1,$2,$3,$4)`,
            [newId(), deviceId, opk.key_id, decodeKeyMaterial(opk.public_key)],
          );
        }
      });

      await recordSecurityEvent(request.auth!.userId, deviceId, "device.registered", {
        platform: body.platform,
      });

      return reply.status(201).send({ device_id: deviceId });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/devices/:deviceId/revoke", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const deviceId = parseUuidParam((request.params as { deviceId: string }).deviceId, "deviceId");
      const owned = await pool.query(
        `SELECT id FROM devices WHERE id = $1 AND user_id = $2`,
        [deviceId, request.auth!.userId],
      );
      if (!owned.rowCount) {
        throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Device not found.", 404);
      }

      await withTransaction(async (client) => {
        await client.query(
          `UPDATE devices SET status = 'revoked', verification_status = 'revoked',
           revoked_at = now(), updated_at = now() WHERE id = $1`,
          [deviceId],
        );
        await client.query(
          `UPDATE sessions SET revoked_at = now()
           WHERE device_id = $1 AND revoked_at IS NULL`,
          [deviceId],
        );
        await client.query(
          `UPDATE device_push_tokens SET revoked_at = now()
           WHERE device_id = $1 AND revoked_at IS NULL`,
          [deviceId],
        );
      });

      await recordSecurityEvent(request.auth!.userId, deviceId, "device.revoked", {});
      await recordAuditEvent({
        actorUserId: request.auth!.userId,
        actorDeviceId: request.auth!.deviceId,
        action: "device.revoked",
        resourceType: "device",
        resourceId: deviceId,
        requestId: request.id,
      });
      hub.revokeDevice(request.auth!.userId, deviceId);
      return reply.send({ revoked: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.post("/v1/devices/:deviceId/verify", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const deviceId = parseUuidParam((request.params as { deviceId: string }).deviceId, "deviceId");
      const result = await pool.query(
        `UPDATE devices SET verification_status = 'verified', updated_at = now()
         WHERE id = $1 AND user_id = $2 AND status = 'active'
         RETURNING id`,
        [deviceId, request.auth!.userId],
      );
      if (!result.rowCount) {
        throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Device not found.", 404);
      }
      await recordSecurityEvent(request.auth!.userId, deviceId, "device.verified", {});
      return reply.send({ verified: true });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

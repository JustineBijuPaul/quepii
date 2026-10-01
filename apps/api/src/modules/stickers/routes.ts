import type { FastifyInstance } from "fastify";
import { AppError, ErrorCodes } from "@quepii/shared";
import { requireAuth } from "../../middleware/auth.js";
import { pool } from "../../infrastructure/db.js";
import { sendError } from "../../shared/errors.js";
import { parseUuidParam } from "../../shared/params.js";

/**
 * Builtin sticker catalog — opaque sticker_key references only.
 * Sticker *messages* still travel as E2EE ciphertext (message_type=sticker).
 * No remote URL assets (tracking/XSS surface closed).
 */
export async function stickerRoutes(app: FastifyInstance) {
  app.get("/v1/stickers/packs", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const packs = await pool.query(
        `SELECT id, name, is_builtin, created_at FROM sticker_packs ORDER BY created_at ASC`,
      );
      return reply.send({
        packs: packs.rows.map((p) => ({
          pack_id: p.id,
          name: p.name,
          is_builtin: p.is_builtin,
          created_at: p.created_at.toISOString(),
        })),
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });

  app.get("/v1/stickers/packs/:packId", { preHandler: requireAuth }, async (request, reply) => {
    try {
      const packId = parseUuidParam((request.params as { packId: string }).packId, "packId");
      const pack = await pool.query(
        `SELECT id, name, is_builtin, created_at FROM sticker_packs WHERE id = $1`,
        [packId],
      );
      if (!pack.rows[0]) {
        throw new AppError(ErrorCodes.STICKER_NOT_AVAILABLE, "Sticker pack not found.", 404);
      }
      const stickers = await pool.query(
        `SELECT id, sticker_key, created_at FROM stickers WHERE pack_id = $1 ORDER BY sticker_key`,
        [packId],
      );
      return reply.send({
        pack_id: pack.rows[0].id,
        name: pack.rows[0].name,
        is_builtin: pack.rows[0].is_builtin,
        stickers: stickers.rows.map((s) => ({
          sticker_id: s.id,
          sticker_key: s.sticker_key,
          // Clients render from trusted local/builtin asset map keyed by sticker_key.
          created_at: s.created_at.toISOString(),
        })),
      });
    } catch (err) {
      return sendError(reply, request, err);
    }
  });
}

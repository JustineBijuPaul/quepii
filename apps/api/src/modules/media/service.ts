import { AppError, ErrorCodes, newId } from "@quepii/shared";
import type {
  CompleteMediaUploadInput,
  CreateAvatarUploadInput,
  CreateMediaUploadInput,
} from "@quepii/validation";
import { env } from "../../config/env.js";
import { pool } from "../../infrastructure/db.js";
import {
  createDownloadUrl,
  createUploadUrl,
  deleteCiphertextObject,
  getCiphertextObject,
  headCiphertextObject,
  newObjectKey,
  putCiphertextObject,
  sha256Base64Url,
} from "../../infrastructure/object-storage.js";
import { decodeKeyMaterial } from "../../shared/crypto-util.js";
import { recordSecurityEvent } from "../security/events.js";

/** Max encrypted avatar size (Module 73) — tighter than chat images. */
export const AVATAR_MAX_ENCRYPTED_BYTES = 5 * 1024 * 1024;

const KIND_LIMITS: Record<string, number> = {
  image: env.MEDIA_MAX_IMAGE_BYTES,
  video: env.MEDIA_MAX_VIDEO_BYTES,
  voice_note: env.MEDIA_MAX_VOICE_BYTES,
  snap: env.MEDIA_MAX_IMAGE_BYTES,
  thumbnail: env.MEDIA_MAX_IMAGE_BYTES,
  document: env.MEDIA_MAX_FILE_BYTES,
  file: env.MEDIA_MAX_FILE_BYTES,
  avatar: AVATAR_MAX_ENCRYPTED_BYTES,
};

async function requireActiveConnection(userId: string) {
  const result = await pool.query(
    `SELECT active_connection_id FROM users WHERE id = $1 AND status = 'active'`,
    [userId],
  );
  const connectionId = result.rows[0]?.active_connection_id as string | null;
  if (!connectionId) {
    throw new AppError(ErrorCodes.FORBIDDEN, "Active partner connection required.", 403);
  }
  return connectionId;
}

export async function createUploadSession(
  auth: { userId: string; deviceId: string },
  input: CreateMediaUploadInput,
) {
  // Avatars use a dedicated path (no partner connection required).
  if (input.kind === "avatar") {
    return createAvatarUploadSession(auth, {
      media_type: input.media_type,
      encrypted_size: input.encrypted_size,
      ciphertext_hash: input.ciphertext_hash,
      encryption_version: input.encryption_version,
    });
  }

  const connectionId = await requireActiveConnection(auth.userId);
  const limit = KIND_LIMITS[input.kind] ?? env.MEDIA_MAX_FILE_BYTES;
  if (input.encrypted_size > limit) {
    throw new AppError(
      ErrorCodes.ATTACHMENT_TOO_LARGE,
      "Encrypted attachment exceeds size limit.",
      413,
    );
  }
  if (input.kind === "voice_note" && input.duration_seconds && input.duration_seconds > 180) {
    throw new AppError(ErrorCodes.VOICE_NOTE_TOO_LONG, "Voice note exceeds maximum duration.", 400);
  }

  const mediaId = newId();
  const objectKey = newObjectKey();
  await pool.query(
    `INSERT INTO media_objects (
      id, owner_user_id, connection_id, object_key, media_type, kind,
      encrypted_size, ciphertext_hash, encryption_version, upload_status
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending')`,
    [
      mediaId,
      auth.userId,
      connectionId,
      objectKey,
      input.media_type ?? null,
      input.kind,
      input.encrypted_size,
      input.ciphertext_hash ? decodeKeyMaterial(input.ciphertext_hash) : null,
      input.encryption_version,
    ],
  );

  const upload = await createUploadUrl(objectKey, mediaId);
  await recordSecurityEvent(auth.userId, auth.deviceId, "media.upload_session", {
    media_id: mediaId,
    kind: input.kind,
  });

  return {
    media_id: mediaId,
    upload_url: upload.upload_url,
    upload_mode: upload.mode,
    expires_at: upload.expires_at,
    max_encrypted_size: limit,
  };
}

/**
 * Module 73 — avatar upload session.
 * Does not require an active partner connection (pre-connect profile setup).
 * Ciphertext only; no public URLs.
 */
export async function createAvatarUploadSession(
  auth: { userId: string; deviceId: string },
  input: CreateAvatarUploadInput,
) {
  if (input.encrypted_size > AVATAR_MAX_ENCRYPTED_BYTES) {
    throw new AppError(
      ErrorCodes.ATTACHMENT_TOO_LARGE,
      "Encrypted avatar exceeds size limit.",
      413,
    );
  }

  // Bind to active connection when present so partner IDOR rules stay connection-scoped.
  const conn = await pool.query(
    `SELECT active_connection_id FROM users WHERE id = $1 AND status = 'active'`,
    [auth.userId],
  );
  const connectionId = (conn.rows[0]?.active_connection_id as string | null) ?? null;

  const mediaId = newId();
  const objectKey = newObjectKey();
  await pool.query(
    `INSERT INTO media_objects (
      id, owner_user_id, connection_id, object_key, media_type, kind,
      encrypted_size, ciphertext_hash, encryption_version, upload_status
    ) VALUES ($1,$2,$3,$4,$5,'avatar',$6,$7,$8,'pending')`,
    [
      mediaId,
      auth.userId,
      connectionId,
      objectKey,
      input.media_type ?? "image/jpeg",
      input.encrypted_size,
      input.ciphertext_hash ? decodeKeyMaterial(input.ciphertext_hash) : null,
      input.encryption_version,
    ],
  );

  const upload = await createUploadUrl(objectKey, mediaId);
  await recordSecurityEvent(auth.userId, auth.deviceId, "media.avatar_upload_session", {
    media_id: mediaId,
  });

  return {
    media_id: mediaId,
    upload_url: upload.upload_url,
    upload_mode: upload.mode,
    expires_at: upload.expires_at,
    max_encrypted_size: AVATAR_MAX_ENCRYPTED_BYTES,
  };
}

/**
 * Associate a completed avatar media object with the authenticated user.
 * Replaces prior avatar only after the new object is confirmed complete.
 */
export async function setUserAvatar(
  auth: { userId: string; deviceId: string },
  mediaId: string,
) {
  const media = await pool.query(
    `SELECT * FROM media_objects
     WHERE id = $1 AND owner_user_id = $2 AND kind = 'avatar' AND deleted_at IS NULL`,
    [mediaId, auth.userId],
  );
  const row = media.rows[0];
  if (!row || row.upload_status !== "complete") {
    throw new AppError(
      ErrorCodes.VALIDATION_ERROR,
      "Avatar media must be a completed upload owned by you.",
      400,
    );
  }

  const prev = await pool.query(
    `SELECT profile_media_id FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [auth.userId],
  );
  const previousMediaId = prev.rows[0]?.profile_media_id as string | null;

  await pool.query(
    `UPDATE users SET profile_media_id = $2, updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL AND status = 'active'`,
    [auth.userId, mediaId],
  );

  // Cleanup previous avatar only after association succeeds.
  if (previousMediaId && previousMediaId !== mediaId) {
    await pool.query(
      `UPDATE media_objects SET upload_status = 'deleted', deleted_at = now()
       WHERE id = $1 AND owner_user_id = $2 AND kind = 'avatar'`,
      [previousMediaId, auth.userId],
    );
    const old = await pool.query(`SELECT object_key FROM media_objects WHERE id = $1`, [
      previousMediaId,
    ]);
    if (old.rows[0]?.object_key) {
      await deleteCiphertextObject(old.rows[0].object_key).catch(() => undefined);
    }
  }

  await recordSecurityEvent(auth.userId, auth.deviceId, "account.avatar_updated", {
    media_id: mediaId,
  });

  return { profile_photo: { media_id: mediaId } };
}

export async function clearUserAvatar(auth: { userId: string; deviceId: string }) {
  const prev = await pool.query(
    `SELECT profile_media_id FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [auth.userId],
  );
  const previousMediaId = prev.rows[0]?.profile_media_id as string | null;

  await pool.query(
    `UPDATE users SET profile_media_id = NULL, updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL AND status = 'active'`,
    [auth.userId],
  );

  if (previousMediaId) {
    await pool.query(
      `UPDATE media_objects SET upload_status = 'deleted', deleted_at = now()
       WHERE id = $1 AND owner_user_id = $2 AND kind = 'avatar'`,
      [previousMediaId, auth.userId],
    );
    const old = await pool.query(`SELECT object_key FROM media_objects WHERE id = $1`, [
      previousMediaId,
    ]);
    if (old.rows[0]?.object_key) {
      await deleteCiphertextObject(old.rows[0].object_key).catch(() => undefined);
    }
  }

  await recordSecurityEvent(auth.userId, auth.deviceId, "account.avatar_cleared", {});
  return { profile_photo: null as null };
}

async function loadOwnedPending(mediaId: string, userId: string) {
  const result = await pool.query(
    `SELECT * FROM media_objects WHERE id = $1 AND owner_user_id = $2`,
    [mediaId, userId],
  );
  const row = result.rows[0];
  if (!row || row.deleted_at) {
    throw new AppError(ErrorCodes.ATTACHMENT_NOT_FOUND, "Media not found.", 404);
  }
  return row;
}

export async function putMediaContent(
  auth: { userId: string; deviceId: string },
  mediaId: string,
  body: Buffer,
) {
  const row = await loadOwnedPending(mediaId, auth.userId);
  if (row.upload_status !== "pending") {
    throw new AppError(ErrorCodes.CONFLICT, "Upload session is not pending.", 409);
  }
  const limit = KIND_LIMITS[row.kind] ?? env.MEDIA_MAX_FILE_BYTES;
  if (body.length > limit || body.length > Number(row.encrypted_size) * 1.05 + 64) {
    throw new AppError(ErrorCodes.ATTACHMENT_TOO_LARGE, "Encrypted blob too large.", 413);
  }
  await putCiphertextObject(row.object_key, body);
  return { uploaded: true, encrypted_size: body.length, ciphertext_hash: sha256Base64Url(body) };
}

export async function completeUpload(
  auth: { userId: string; deviceId: string },
  input: CompleteMediaUploadInput,
) {
  const row = await loadOwnedPending(input.media_id, auth.userId);
  if (row.upload_status === "complete") {
    return { media_id: row.id, status: "ready" as const };
  }
  if (row.upload_status !== "pending") {
    throw new AppError(ErrorCodes.CONFLICT, "Upload cannot be completed.", 409);
  }

  const head = await headCiphertextObject(row.object_key);
  if (!head) {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "Encrypted object not found in storage.", 400);
  }
  if (head.size !== input.encrypted_size) {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "Encrypted size mismatch.", 400);
  }

  // Verify hash against stored object (do not trust client alone)
  const blob = await getCiphertextObject(row.object_key);
  const actualHash = sha256Base64Url(blob);
  if (actualHash !== input.ciphertext_hash) {
    await deleteCiphertextObject(row.object_key);
    await pool.query(
      `UPDATE media_objects SET upload_status = 'failed' WHERE id = $1`,
      [row.id],
    );
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "Ciphertext hash mismatch.", 400);
  }

  await pool.query(
    `UPDATE media_objects
     SET upload_status = 'complete', encrypted_size = $2, ciphertext_hash = $3
     WHERE id = $1`,
    [row.id, input.encrypted_size, decodeKeyMaterial(input.ciphertext_hash)],
  );

  return { media_id: row.id, status: "ready" as const };
}

async function assertMediaAccess(userId: string, mediaId: string, deviceId?: string) {
  const result = await pool.query(
    `SELECT m.*, u.active_connection_id AS requester_connection
     FROM media_objects m
     JOIN users u ON u.id = $2
     WHERE m.id = $1`,
    [mediaId, userId],
  );
  const row = result.rows[0];
  if (!row || row.deleted_at || row.upload_status === "deleted") {
    throw new AppError(ErrorCodes.ATTACHMENT_NOT_FOUND, "Media not found.", 404);
  }
  if (row.upload_status !== "complete") {
    throw new AppError(ErrorCodes.ATTACHMENT_NOT_FOUND, "Media not ready.", 404);
  }
  if (row.expires_at && row.expires_at < new Date()) {
    throw new AppError(ErrorCodes.SNAP_EXPIRED, "Media has expired.", 410);
  }
  const isOwner = row.owner_user_id === userId;
  const sameConnection =
    row.connection_id &&
    row.requester_connection &&
    row.connection_id === row.requester_connection;

  // Partner may download the owner's current avatar when sharing an active connection
  // (avatars may be uploaded before connect, so connection_id on the object can be null).
  let partnerAvatar = false;
  if (!isOwner && !sameConnection && row.kind === "avatar" && row.requester_connection) {
    const partner = await pool.query(
      `SELECT 1 FROM users
       WHERE id = $1
         AND profile_media_id = $2
         AND active_connection_id = $3
         AND deleted_at IS NULL
         AND status = 'active'`,
      [row.owner_user_id, mediaId, row.requester_connection],
    );
    partnerAvatar = Boolean(partner.rowCount);
  }

  if (!isOwner && !sameConnection && !partnerAvatar) {
    throw new AppError(
      ErrorCodes.ATTACHMENT_NOT_AUTHORIZED,
      "Not authorized to access this media.",
      403,
    );
  }
  if (row.kind === "snap" && !isOwner) {
    const snap = await pool.query(
      `SELECT opened_at, opened_by_device_id, expires_at, deleted_at
       FROM snaps WHERE media_id = $1 AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [mediaId],
    );
    const opened = snap.rows[0];
    if (
      !opened ||
      !deviceId ||
      !opened.opened_at ||
      opened.opened_by_device_id !== deviceId ||
      opened.expires_at < new Date()
    ) {
      throw new AppError(ErrorCodes.SNAP_NOT_AUTHORIZED, "Snap is not open on this device.", 403);
    }
  }
  return row;
}

export async function getMediaDownload(
  auth: { userId: string; deviceId: string },
  mediaId: string,
) {
  const row = await assertMediaAccess(auth.userId, mediaId, auth.deviceId);
  const download = await createDownloadUrl(row.object_key, row.id);
  return {
    media_id: row.id,
    kind: row.kind,
    encrypted_size: Number(row.encrypted_size),
    encryption_version: row.encryption_version,
    ciphertext_hash: row.ciphertext_hash
      ? Buffer.from(row.ciphertext_hash).toString("base64url")
      : null,
    download_url: download.download_url,
    download_mode: download.mode,
    expires_at: download.expires_at,
  };
}

export async function streamMediaContent(
  auth: { userId: string; deviceId: string },
  mediaId: string,
) {
  const row = await assertMediaAccess(auth.userId, mediaId, auth.deviceId);
  const body = await getCiphertextObject(row.object_key);
  return { body, mediaId: row.id };
}

export async function deleteMedia(auth: { userId: string; deviceId: string }, mediaId: string) {
  // Owner-only delete (pending or complete). Strangers get 404 — no existence oracle for others' IDs.
  const result = await pool.query(
    `SELECT * FROM media_objects WHERE id = $1 AND owner_user_id = $2 AND deleted_at IS NULL`,
    [mediaId, auth.userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new AppError(ErrorCodes.ATTACHMENT_NOT_FOUND, "Media not found.", 404);
  }
  await pool.query(
    `UPDATE media_objects SET upload_status = 'deleted', deleted_at = now() WHERE id = $1`,
    [row.id],
  );
  if (row.kind === "avatar") {
    await pool.query(
      `UPDATE users SET profile_media_id = NULL, updated_at = now()
       WHERE id = $1 AND profile_media_id = $2`,
      [auth.userId, mediaId],
    );
  }
  await deleteCiphertextObject(row.object_key);
  await recordSecurityEvent(auth.userId, auth.deviceId, "media.deleted", { media_id: mediaId });
  return { deleted: true };
}

export async function linkMessageMedia(messageId: string, mediaId: string, userId: string) {
  const msg = await pool.query(
    `SELECT m.id, c.user_a_id, c.user_b_id
     FROM messages m
     JOIN conversations conv ON conv.id = m.conversation_id
     JOIN connections c ON c.id = conv.connection_id
     WHERE m.id = $1`,
    [messageId],
  );
  if (!msg.rows[0] || (msg.rows[0].user_a_id !== userId && msg.rows[0].user_b_id !== userId)) {
    throw new AppError(ErrorCodes.FORBIDDEN, "Not authorized for this message.", 403);
  }
  await assertMediaAccess(userId, mediaId);
  await pool.query(
    `INSERT INTO message_media (message_id, media_id) VALUES ($1,$2)
     ON CONFLICT DO NOTHING`,
    [messageId, mediaId],
  );
  return { linked: true };
}

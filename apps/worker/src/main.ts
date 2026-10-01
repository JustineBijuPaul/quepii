import pg from "pg";
import { Redis } from "ioredis";
import { env } from "./env.js";
import { deleteCiphertextObject } from "./storage.js";

const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3, lazyConnect: true });

const MAX_JOB_ATTEMPTS = 5;
const STALE_RUNNING_MINUTES = 10;

function log(event: string, fields: Record<string, unknown> = {}) {
  // Structured worker logs — never include plaintext / tokens / ciphertext
  console.log(JSON.stringify({ ts: new Date().toISOString(), service: "quepii-worker", event, ...fields }));
}

/**
 * Background workers must be idempotent.
 * Jobs operate on IDs and ciphertext objects — never plaintext private content.
 */
async function expireSnaps() {
  const result = await pool.query(
    `UPDATE snaps
     SET deleted_at = now()
     WHERE deleted_at IS NULL AND expires_at < now()
     RETURNING id, media_id`,
  );
  for (const row of result.rows) {
    const media = await pool.query(
      `UPDATE media_objects
       SET upload_status = 'deleted', deleted_at = COALESCE(deleted_at, now())
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING object_key`,
      [row.media_id],
    );
    if (media.rows[0]?.object_key) {
      await deleteCiphertextObject(env, media.rows[0].object_key as string);
    }
  }
  const mediaExpired = await pool.query(
    `UPDATE media_objects
     SET upload_status = 'deleted', deleted_at = now()
     WHERE deleted_at IS NULL AND expires_at IS NOT NULL AND expires_at < now()
     RETURNING id, object_key`,
  );
  for (const row of mediaExpired.rows) {
    if (row.object_key) await deleteCiphertextObject(env, row.object_key as string);
  }
  if (result.rowCount || mediaExpired.rowCount) {
    log("expire_snaps", { snaps: result.rowCount, media: mediaExpired.rowCount });
  }
}

/**
 * Conservative orphan cleanup: abandoned pending uploads (never completed).
 * Does not delete merely because a lookup failed — only age + pending status.
 */
async function cleanupStalePendingUploads() {
  const result = await pool.query(
    `UPDATE media_objects
     SET upload_status = 'failed', deleted_at = COALESCE(deleted_at, now())
     WHERE deleted_at IS NULL
       AND upload_status = 'pending'
       AND created_at < now() - interval '24 hours'
     RETURNING id`,
  );
  if (result.rowCount) log("stale_pending_uploads", { marked: result.rowCount });
}

/** Physically delete soft-deleted media blobs (idempotent). */
async function garbageCollectDeletedMedia() {
  const rows = await pool.query(
    `SELECT id, object_key FROM media_objects
     WHERE deleted_at IS NOT NULL
       AND object_key IS NOT NULL
       AND object_key NOT LIKE 'deleted/%'
       AND deleted_at < now() - interval '1 minute'
     ORDER BY deleted_at ASC
     LIMIT 25`,
  );
  let deleted = 0;
  for (const row of rows.rows) {
    await deleteCiphertextObject(env, row.object_key as string);
    // Tombstone key so we do not re-delete forever (UNIQUE constraint preserved)
    await pool.query(
      `UPDATE media_objects SET object_key = 'deleted/' || id::text WHERE id = $1`,
      [row.id],
    );
    deleted += 1;
  }
  if (deleted) log("media_gc", { deleted });
}

async function expireStaleCalls() {
  const result = await pool.query(
    `UPDATE calls SET status = 'missed', ended_at = now(), end_reason = 'timeout'
     WHERE status = 'ringing' AND created_at < now() - interval '60 seconds'
     RETURNING id`,
  );
  if (result.rowCount) log("expire_calls", { missed: result.rowCount });
}

/**
 * Drain push outbox — payloads are already minimal (no plaintext).
 * Provider adapters plug in here; for now acknowledge by trimming.
 */
async function processPushOutbox() {
  let processed = 0;
  for (let i = 0; i < 50; i += 1) {
    const item = await redis.rpop("push:outbox");
    if (!item) break;
    try {
      const parsed = JSON.parse(item) as {
        payload?: { type?: string; body?: string };
        token_fp?: string;
      };
      // Fail closed if unexpected plaintext sentinel patterns appear
      if (
        item.includes("QUEPII_PRIVATE") ||
        item.includes("QUEPII_STORAGE_PRIVATE") ||
        item.includes("QUEPII_LOCAL_PRIVATE")
      ) {
        log("push_outbox_rejected", { reason: "sentinel_detected", token_fp: parsed.token_fp });
        continue;
      }
      // Dev sink: mark delivered. Production: FCM/APNs/WebPush adapters.
      processed += 1;
      void parsed.payload?.type;
    } catch {
      log("push_outbox_malformed", {});
    }
  }
  if (processed) log("push_outbox_processed", { processed });
}

async function claimDeletionJob() {
  // Reclaim stale running jobs + claim pending atomically
  const claimed = await pool.query(
    `UPDATE deletion_jobs SET status = 'running',
       started_at = now(), attempts = attempts + 1
     WHERE id = (
       SELECT id FROM deletion_jobs
       WHERE (status = 'pending' AND scheduled_at <= now())
          OR (status = 'running' AND started_at < now() - make_interval(mins => $1))
       ORDER BY scheduled_at ASC
       FOR UPDATE SKIP LOCKED
       LIMIT 1
     )
     RETURNING id, user_id, stage, attempts`,
    [STALE_RUNNING_MINUTES],
  );
  return claimed.rows[0] as
    | { id: string; user_id: string; stage: string; attempts: number }
    | undefined;
}

async function processDeletionJobs() {
  for (let n = 0; n < 5; n += 1) {
    const job = await claimDeletionJob();
    if (!job) break;

    if (job.attempts > MAX_JOB_ATTEMPTS) {
      await pool.query(
        `UPDATE deletion_jobs SET status = 'failed', error = 'max_attempts', completed_at = now()
         WHERE id = $1`,
        [job.id],
      );
      log("deletion_dead_letter", { id: job.id, attempts: job.attempts });
      continue;
    }

    try {
      await pool.query(
        `UPDATE device_push_tokens SET revoked_at = now()
         WHERE device_id IN (SELECT id FROM devices WHERE user_id = $1) AND revoked_at IS NULL`,
        [job.user_id],
      );

      const media = await pool.query(
        `UPDATE media_objects SET upload_status = 'deleted', deleted_at = COALESCE(deleted_at, now())
         WHERE owner_user_id = $1 AND deleted_at IS NULL
         RETURNING object_key`,
        [job.user_id],
      );
      for (const row of media.rows) {
        if (row.object_key) await deleteCiphertextObject(env, row.object_key as string);
      }

      const conn = await pool.query(`SELECT active_connection_id FROM users WHERE id = $1`, [
        job.user_id,
      ]);
      const connectionId = conn.rows[0]?.active_connection_id as string | undefined;
      if (connectionId) {
        await pool.query(
          `UPDATE connections SET status = 'disconnected',
             disconnected_at = COALESCE(disconnected_at, now()), updated_at = now()
           WHERE id = $1 AND status = 'connected'`,
          [connectionId],
        );
        await pool.query(
          `UPDATE connection_members SET is_active = false
           WHERE connection_id = $1 AND is_active = true`,
          [connectionId],
        );
        await pool.query(
          `UPDATE users SET active_connection_id = NULL, updated_at = now()
           WHERE active_connection_id = $1`,
          [connectionId],
        );
      }

      await pool.query(
        `UPDATE users SET status = 'deleted', deleted_at = now(), email = NULL, phone_number = NULL,
           email_normalized = NULL, phone_normalized = NULL, username = NULL, display_name = NULL,
           password_hash = NULL, active_connection_id = NULL
         WHERE id = $1`,
        [job.user_id],
      );

      await pool.query(
        `UPDATE deletion_jobs SET status = 'completed', completed_at = now(), stage = 'completed'
         WHERE id = $1`,
        [job.id],
      );
      log("deletion_completed", { id: job.id });
    } catch (err) {
      // Exponential backoff with jitter (bounded); never embed secrets in error.
      const backoffSec = Math.min(300, 2 ** Math.min(job.attempts, 8) + Math.floor(Math.random() * 10));
      await pool.query(
        `UPDATE deletion_jobs SET status = 'pending', error = $2,
           scheduled_at = now() + make_interval(secs => $3)
         WHERE id = $1`,
        [job.id, String(err).slice(0, 500), backoffSec],
      );
      log("deletion_retry", { id: job.id, attempts: job.attempts, backoff_sec: backoffSec });
    }
  }
}

/** Revoke push tokens for revoked devices (retention hygiene). */
async function cleanupRevokedDeviceTokens() {
  const result = await pool.query(
    `UPDATE device_push_tokens t SET revoked_at = now()
     FROM devices d
     WHERE t.device_id = d.id AND d.status = 'revoked' AND t.revoked_at IS NULL`,
  );
  if (result.rowCount) log("push_token_cleanup", { revoked: result.rowCount });
}

async function tick() {
  await expireSnaps();
  await cleanupStalePendingUploads();
  await garbageCollectDeletedMedia();
  await expireStaleCalls();
  await processPushOutbox();
  await processDeletionJobs();
  await cleanupRevokedDeviceTokens();
}

async function main() {
  if (redis.status === "wait") await redis.connect();
  log("started", {});
  await tick();
  setInterval(() => {
    tick().catch((err) => log("tick_failed", { message: String(err).slice(0, 200) }));
  }, 30_000);
}

main().catch((err) => {
  console.error(JSON.stringify({ event: "fatal", message: String(err) }));
  process.exit(1);
});

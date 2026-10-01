import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import pg from "pg";
import { loadConfig } from "@quepii/config";

const root = resolve(import.meta.dirname, "../../../");
loadDotenv({ path: resolve(root, ".env") });
const env = loadConfig(process.env);

const pool = new pg.Pool({ connectionString: env.DATABASE_URL });

/**
 * Background workers must be idempotent.
 * Jobs: expired snaps, deletion stages, token cleanup, retention.
 * Never process or log plaintext private content.
 */
async function expireSnaps() {
  const result = await pool.query(
    `UPDATE snaps
     SET deleted_at = now()
     WHERE deleted_at IS NULL AND expires_at < now()
     RETURNING id, media_id`,
  );
  for (const row of result.rows) {
    await pool.query(
      `UPDATE media_objects
       SET upload_status = 'deleted', deleted_at = COALESCE(deleted_at, now())
       WHERE id = $1 AND deleted_at IS NULL`,
      [row.media_id],
    );
  }
  // Also expire media objects past expires_at (view-once grace / snap TTL)
  const media = await pool.query(
    `UPDATE media_objects
     SET upload_status = 'deleted', deleted_at = now()
     WHERE deleted_at IS NULL AND expires_at IS NOT NULL AND expires_at < now()
     RETURNING id`,
  );
  if (result.rowCount || media.rowCount) {
    console.log(
      JSON.stringify({
        job: "expire_snaps",
        snaps: result.rowCount,
        media: media.rowCount,
      }),
    );
  }
}

async function processDeletionJobs() {
  const jobs = await pool.query(
    `SELECT id, user_id, stage FROM deletion_jobs
     WHERE status IN ('pending', 'running')
     ORDER BY scheduled_at ASC
     LIMIT 10`,
  );
  for (const job of jobs.rows) {
    await pool.query(
      `UPDATE deletion_jobs SET status = 'running', started_at = COALESCE(started_at, now()), attempts = attempts + 1
       WHERE id = $1`,
      [job.id],
    );
    // Stage progression: revoke_access already done at API; continue cleanup.
    await pool.query(
      `UPDATE device_push_tokens SET revoked_at = now()
       WHERE device_id IN (SELECT id FROM devices WHERE user_id = $1) AND revoked_at IS NULL`,
      [job.user_id],
    );
    await pool.query(
      `UPDATE media_objects SET upload_status = 'deleted', deleted_at = now()
       WHERE owner_user_id = $1 AND deleted_at IS NULL`,
      [job.user_id],
    );
    // Ensure partner connection is torn down if API stage was interrupted.
    const conn = await pool.query(
      `SELECT active_connection_id FROM users WHERE id = $1`,
      [job.user_id],
    );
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
    console.log(JSON.stringify({ job: "deletion", id: job.id, user_id: job.user_id }));
  }
}

async function tick() {
  await expireSnaps();
  await processDeletionJobs();
}

async function main() {
  console.log(JSON.stringify({ service: "quepii-worker", status: "started" }));
  await tick();
  setInterval(() => {
    tick().catch((err) => console.error(JSON.stringify({ error: "worker_tick_failed", message: String(err) })));
  }, 30_000);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

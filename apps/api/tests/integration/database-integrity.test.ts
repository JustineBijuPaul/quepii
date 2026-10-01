import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import pg from "pg";
import { randomUUID } from "node:crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://quepii:quepii@localhost:5434/quepii";

test("connection_members unique active partner constraint exists", async () => {
  const pool = new pg.Pool({ connectionString: DATABASE_URL });
  try {
    const idx = await pool.query(
      `SELECT indexname FROM pg_indexes
       WHERE tablename = 'connection_members'
         AND indexname = 'connection_members_one_active_connection'`,
    );
    assert.equal(idx.rowCount, 1);

    const a = randomUUID();
    const b = randomUUID();
    const c = randomUUID();
    const conn1 = randomUUID();
    const conn2 = randomUUID();

    await pool.query("BEGIN");
    await pool.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, status)
       VALUES ($1,$2,$3,'x','active'), ($4,$5,$6,'x','active'), ($7,$8,$9,'x','active')`,
      [
        a,
        `${a}@t.example`,
        `${a}@t.example`,
        b,
        `${b}@t.example`,
        `${b}@t.example`,
        c,
        `${c}@t.example`,
        `${c}@t.example`,
      ],
    );
    const [ua, ub] = a < b ? [a, b] : [b, a];
    await pool.query(
      `INSERT INTO connections (id, user_a_id, user_b_id, status) VALUES ($1,$2,$3,'connected')`,
      [conn1, ua, ub],
    );
    await pool.query(
      `INSERT INTO connection_members (connection_id, user_id, is_active) VALUES ($1,$2,true), ($1,$3,true)`,
      [conn1, a, b],
    );

    const [ua2, uc] = a < c ? [a, c] : [c, a];
    await pool.query(
      `INSERT INTO connections (id, user_a_id, user_b_id, status) VALUES ($1,$2,$3,'connected')`,
      [conn2, ua2, uc],
    );
    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO connection_members (connection_id, user_id, is_active) VALUES ($1,$2,true)`,
          [conn2, a],
        ),
      /unique|duplicate/i,
    );
    await pool.query("ROLLBACK");
  } finally {
    await pool.end();
  }
});

test("sessions.refresh_token_hash is unique", async () => {
  const pool = new pg.Pool({ connectionString: DATABASE_URL });
  try {
    const idx = await pool.query(
      `SELECT indexname FROM pg_indexes
       WHERE tablename = 'sessions' AND indexname = 'sessions_refresh_token_hash_idx'`,
    );
    assert.equal(idx.rowCount, 1);
  } finally {
    await pool.end();
  }
});

import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import pg from "pg";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required for migrations");
}

const migrationsDir = resolve(root, "database/migrations");

async function migrate() {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql"))
      .sort();

    for (const file of files) {
      const id = file.replace(/\.sql$/, "");
      const existing = await client.query("SELECT 1 FROM schema_migrations WHERE id = $1", [id]);
      if (existing.rowCount) {
        console.log(`skip ${id}`);
        continue;
      }
      const sql = await readFile(resolve(migrationsDir, file), "utf8");
      console.log(`apply ${id}`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [id]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }
    console.log("migrations complete");
  } finally {
    await client.end();
  }
}

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import argon2 from "argon2";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { generateIdentityKeyPair, encodePublicKey } from "@quepii/crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed production database");
  }
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const passwordHash = await argon2.hash("TestPassword123!");
    const userA = randomUUID();
    const userB = randomUUID();
    const deviceA = randomUUID();
    const deviceB = randomUUID();

    const idA = generateIdentityKeyPair();
    const idB = generateIdentityKeyPair();

    await client.query("BEGIN");
    await client.query(
      `INSERT INTO users (id, email, email_normalized, username, display_name, password_hash, status, email_verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,'active', now()), ($7,$8,$9,$10,$11,$6,'active', now())
       ON CONFLICT DO NOTHING`,
      [
        userA,
        "alice@example.com",
        "alice@example.com",
        "alice_test",
        "Alice",
        passwordHash,
        userB,
        "bob@example.com",
        "bob@example.com",
        "bob_test",
        "Bob",
      ],
    );

    await client.query(
      `INSERT INTO devices (id, user_id, platform, device_name, identity_key_algorithm, identity_public_key, verification_status, status)
       VALUES ($1,$2,'web','Alice Web',$3,$4,'verified','active'),
              ($5,$6,'web','Bob Web',$7,$8,'verified','active')
       ON CONFLICT DO NOTHING`,
      [
        deviceA,
        userA,
        idA.algorithm,
        Buffer.from(idA.publicKey),
        deviceB,
        userB,
        idB.algorithm,
        Buffer.from(idB.publicKey),
      ],
    );

    await client.query("COMMIT");
    console.log(
      JSON.stringify(
        {
          note: "Synthetic test users only — no real PII",
          users: [
            { id: userA, email: "alice@example.com", password: "TestPassword123!", device_id: deviceA },
            { id: userB, email: "bob@example.com", password: "TestPassword123!", device_id: deviceB },
          ],
          identity_public_keys: {
            alice: encodePublicKey(idA.publicKey),
            bob: encodePublicKey(idB.publicKey),
          },
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});

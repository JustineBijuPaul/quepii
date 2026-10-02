import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "./index.js";

function baseEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "test",
    APP_URL: "http://localhost:3000",
    API_URL: "http://localhost:3001",
    API_PUBLIC_URL: "http://localhost:3001",
    DATABASE_URL: "postgresql://quepii:quepii@localhost:5432/quepii",
    REDIS_URL: "redis://localhost:6379",
    JWT_ACCESS_SECRET: "test-only-access-secret-do-not-use-in-prod!!",
    S3_ENDPOINT: "http://localhost:9000",
    S3_REGION: "us-east-1",
    S3_BUCKET: "quepii-media-test",
    S3_ACCESS_KEY_ID: "minioadmin",
    S3_SECRET_ACCESS_KEY: "minioadmin",
    CORS_ORIGINS: "http://localhost:3000",
    ...overrides,
  };
}

test("loadConfig accepts valid development-like env", () => {
  const cfg = loadConfig(baseEnv());
  assert.equal(cfg.NODE_ENV, "test");
  assert.deepEqual(cfg.corsOrigins, ["http://localhost:3000"]);
  assert.equal(cfg.AUTH_RATE_LIMIT_MAX, 20);
});

test("loadConfig fails closed when DATABASE_URL missing", () => {
  const env = baseEnv();
  delete env.DATABASE_URL;
  assert.throws(() => loadConfig(env), /Invalid configuration/);
});

test("loadConfig fails closed when JWT secret too short", () => {
  assert.throws(
    () => loadConfig(baseEnv({ JWT_ACCESS_SECRET: "short" })),
    /Invalid configuration/,
  );
});

test("production rejects wildcard CORS", () => {
  assert.throws(
    () =>
      loadConfig(
        baseEnv({
          NODE_ENV: "production",
          JWT_ACCESS_SECRET: "a".repeat(48),
          CORS_ORIGINS: "*",
        }),
      ),
    /wildcard/,
  );
});

test("production rejects ci-only JWT secret", () => {
  assert.throws(
    () =>
      loadConfig(
        baseEnv({
          NODE_ENV: "production",
          JWT_ACCESS_SECRET: "ci-only-access-secret-do-not-use-in-prod!!xx",
          CORS_ORIGINS: "https://quepii.example",
        }),
      ),
    /strong unique secret/,
  );
});

test("production accepts strong secret and explicit CORS", () => {
  const cfg = loadConfig(
    baseEnv({
      NODE_ENV: "production",
      JWT_ACCESS_SECRET: "x".repeat(48),
      CORS_ORIGINS: "https://quepii.example",
      LOG_LEVEL: "info",
    }),
  );
  assert.equal(cfg.isProductionLike, true);
  assert.equal(cfg.REQUIRE_EMAIL_VERIFICATION, true);
});

test("production TURN_URLS requires HMAC secret and rejects static username", () => {
  assert.throws(
    () =>
      loadConfig(
        baseEnv({
          NODE_ENV: "production",
          JWT_ACCESS_SECRET: "x".repeat(48),
          CORS_ORIGINS: "https://quepii.example",
          LOG_LEVEL: "info",
          TURN_URLS: "turn:turn.example:3478",
        }),
      ),
    /TURN_CREDENTIAL/,
  );
  assert.throws(
    () =>
      loadConfig(
        baseEnv({
          NODE_ENV: "production",
          JWT_ACCESS_SECRET: "x".repeat(48),
          CORS_ORIGINS: "https://quepii.example",
          LOG_LEVEL: "info",
          TURN_URLS: "turn:turn.example:3478",
          TURN_CREDENTIAL: "y".repeat(32),
          TURN_USERNAME: "static-user",
        }),
      ),
    /TURN_USERNAME/,
  );
  const cfg = loadConfig(
    baseEnv({
      NODE_ENV: "production",
      JWT_ACCESS_SECRET: "x".repeat(48),
      CORS_ORIGINS: "https://quepii.example",
      LOG_LEVEL: "info",
      TURN_URLS: "turn:turn.example:3478",
      TURN_CREDENTIAL: "y".repeat(32),
    }),
  );
  assert.equal(cfg.TURN_CREDENTIAL_TTL_SECONDS, 300);
});

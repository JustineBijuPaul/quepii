/**
 * Module 79 — production secret loading.
 *
 * Modes:
 * - env: process.env (local/dev; current compose injects env at runtime)
 * - oci-vault: fetch via OCI CLI instance-principal (ops entrypoint preferred)
 *
 * Rules:
 * - Never log secret values
 * - Production fail-closed if required secrets missing
 * - User E2EE private keys are NEVER loaded from Vault
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type SecretsProviderMode = "env" | "oci-vault";

export type SecretBundleName =
  | "database"
  | "redis"
  | "auth"
  | "turn"
  | "email"
  | "push"
  | "object-storage"
  | "backup-encryption";

const ENV_MAP: Record<SecretBundleName, string[]> = {
  database: ["DATABASE_URL"],
  redis: ["REDIS_URL"],
  auth: ["JWT_ACCESS_SECRET"],
  turn: ["TURN_CREDENTIAL"],
  email: ["EMAIL_SMTP_URL"],
  push: ["FCM_SERVER_KEY", "APNS_KEY_ID", "VAPID_PRIVATE_KEY"],
  "object-storage": ["S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"],
  "backup-encryption": ["BACKUP_ENCRYPTION_KEY"],
};

export function secretsProviderMode(env: NodeJS.ProcessEnv = process.env): SecretsProviderMode {
  const mode = (env.SECRETS_PROVIDER ?? "env").toLowerCase();
  return mode === "oci-vault" ? "oci-vault" : "env";
}

/**
 * Map Vault bundle JSON → process.env keys without logging values.
 * Bundle shape example: { "DATABASE_URL": "...", "JWT_ACCESS_SECRET": "..." }
 */
export function applySecretBundle(
  bundle: Record<string, string>,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const applied: string[] = [];
  for (const [key, value] of Object.entries(bundle)) {
    if (typeof value !== "string" || !value) continue;
    // Refuse to inject anything that looks like client E2EE material.
    if (/private_key|identity_key|recovery_secret|media_key/i.test(key)) {
      throw new Error(`Refusing to load forbidden secret key name: ${key}`);
    }
    env[key] = value;
    applied.push(key);
  }
  return applied;
}

/**
 * Fetch a named secret content from OCI Vault using OCI CLI + instance principal.
 * Preferred production path is the container entrypoint; this is a runtime fallback.
 */
export async function fetchOciSecretBundle(
  secretName: string,
  opts?: { region?: string },
): Promise<Record<string, string>> {
  const region = opts?.region ?? process.env.OCI_REGION ?? "";
  const args = [
    "secrets",
    "secret-bundle",
    "get-secret-bundle-by-name",
    "--secret-name",
    secretName,
    "--auth",
    "instance_principal",
    "--raw-output",
    "--query",
    "data.\"secret-bundle-content\".content",
  ];
  if (region) args.push("--region", region);

  try {
    const { stdout } = await execFileAsync("oci", args, {
      timeout: 20_000,
      maxBuffer: 2 * 1024 * 1024,
      env: process.env,
    });
    const b64 = stdout.trim();
    if (!b64) throw new Error("empty secret bundle");
    const json = Buffer.from(b64, "base64").toString("utf8");
    const parsed = JSON.parse(json) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "oci secret fetch failed";
    // Never include stdout/stderr that might echo secret material.
    throw new Error(`OCI Vault fetch failed for ${secretName}: ${msg.split("\n")[0]}`);
  }
}

/**
 * Load production secrets before config validation.
 * Returns opaque names of bundles loaded — never values.
 */
export async function loadProductionSecrets(
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ mode: SecretsProviderMode; bundles: string[] }> {
  const mode = secretsProviderMode(env);
  const environment = env.SECRETS_ENVIRONMENT ?? env.NODE_ENV ?? "production";
  const required = (env.SECRETS_REQUIRED_BUNDLES ?? "database,redis,auth")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as SecretBundleName[];

  if (mode === "env") {
    const missing = required.flatMap((b) =>
      (ENV_MAP[b] ?? []).filter((k) => !env[k] || String(env[k]).length === 0),
    );
    if (
      (environment === "production" || environment === "staging") &&
      missing.length
    ) {
      throw new Error(
        `Required secrets missing from environment: ${missing.join(", ")}. Refusing to start.`,
      );
    }
    return { mode, bundles: required };
  }

  // oci-vault
  const loaded: string[] = [];
  for (const bundle of required) {
    const name = `quepii/${environment}/${bundle}`;
    const content = await fetchOciSecretBundle(name);
    applySecretBundle(content, env);
    loaded.push(name);
  }
  return { mode, bundles: loaded };
}

/** Redact helper for operator diagnostics — never print values. */
export function redactSecretKey(key: string): string {
  return key.replace(/(SECRET|PASSWORD|TOKEN|KEY|CREDENTIAL).*/i, "$1=[REDACTED]");
}

import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  APP_NAME: z.string().default("quepii"),
  APP_URL: z.string().url(),
  API_URL: z.string().url(),
  API_PUBLIC_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().default("quepii"),
  JWT_AUDIENCE: z.string().default("quepii-api"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(2_592_000),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((v) => v === "true" || v === "1"),
  /** local = filesystem ciphertext store; s3 = MinIO/S3 (default). */
  MEDIA_STORAGE: z.enum(["local", "s3"]).default("s3"),
  MEDIA_LOCAL_DIR: z.string().optional(),
  MEDIA_UPLOAD_URL_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  MEDIA_MAX_IMAGE_BYTES: z.coerce.number().int().positive().default(20 * 1024 * 1024),
  MEDIA_MAX_VIDEO_BYTES: z.coerce.number().int().positive().default(100 * 1024 * 1024),
  MEDIA_MAX_VOICE_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  MEDIA_MAX_FILE_BYTES: z.coerce.number().int().positive().default(50 * 1024 * 1024),
  SNAP_DEFAULT_TTL_SECONDS: z.coerce.number().int().positive().default(86_400),
  CORS_ORIGINS: z.string().min(1),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  /** Stricter bucket for auth-sensitive endpoints (login/register/refresh/verify). */
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  INVITE_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  VERIFY_CODE_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  /**
   * When true, login requires email_verified_at.
   * Unset → enabled automatically for staging/production; false for local/test (OD-007).
   */
  REQUIRE_EMAIL_VERIFICATION: z.enum(["true", "false", "1", "0"]).optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  STUN_URLS: z.string().optional(),
  TURN_URLS: z.string().optional(),
  TURN_USERNAME: z.string().optional(),
  TURN_CREDENTIAL: z.string().optional(),
});

export type AppConfig = Omit<z.infer<typeof envSchema>, "REQUIRE_EMAIL_VERIFICATION"> & {
  corsOrigins: string[];
  isProductionLike: boolean;
  REQUIRE_EMAIL_VERIFICATION: boolean;
};

/**
 * Fail closed: missing/invalid security configuration must prevent startup.
 * Never disable security when config is missing.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid configuration: ${issues}`);
  }

  const data = parsed.data;
  const isProductionLike = data.NODE_ENV === "production" || data.NODE_ENV === "staging";

  if (isProductionLike) {
    if (
      data.JWT_ACCESS_SECRET.includes("change-me") ||
      data.JWT_ACCESS_SECRET.includes("dev-only") ||
      data.JWT_ACCESS_SECRET.includes("ci-only")
    ) {
      throw new Error("Production/staging JWT_ACCESS_SECRET must be a strong unique secret");
    }
    if (data.JWT_ACCESS_SECRET.length < 48) {
      throw new Error("Production/staging JWT_ACCESS_SECRET must be at least 48 characters");
    }
    if (data.CORS_ORIGINS.includes("*")) {
      throw new Error("Production/staging CORS_ORIGINS must not use wildcard");
    }
    if (data.LOG_LEVEL === "debug" || data.LOG_LEVEL === "trace") {
      throw new Error("Production/staging LOG_LEVEL must not be debug/trace");
    }
  }

  const requireEmailVerification =
    data.REQUIRE_EMAIL_VERIFICATION === undefined
      ? isProductionLike
      : data.REQUIRE_EMAIL_VERIFICATION === "true" || data.REQUIRE_EMAIL_VERIFICATION === "1";

  return {
    ...data,
    REQUIRE_EMAIL_VERIFICATION: requireEmailVerification,
    corsOrigins: data.CORS_ORIGINS.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    isProductionLike,
  };
}

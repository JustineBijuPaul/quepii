import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../config/env.js";

/**
 * Ciphertext-only object storage.
 * Never decrypts; never logs body contents.
 */
const localRoot =
  env.MEDIA_LOCAL_DIR ?? join(tmpdir(), "quepii-media", env.S3_BUCKET);

let s3: S3Client | null = null;

function getS3(): S3Client {
  if (!s3) {
    s3 = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE ?? true,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3;
}

export function newObjectKey(): string {
  // Opaque path — no user/email/filename leakage
  const a = randomBytes(16).toString("hex");
  const b = randomBytes(16).toString("hex");
  return `o/${a.slice(0, 2)}/${a}/${b}`;
}

export async function putCiphertextObject(objectKey: string, body: Buffer): Promise<void> {
  if (env.MEDIA_STORAGE === "local") {
    const path = join(localRoot, objectKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    return;
  }
  await getS3().send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey,
      Body: body,
      ContentType: "application/octet-stream",
    }),
  );
}

export async function getCiphertextObject(objectKey: string): Promise<Buffer> {
  if (env.MEDIA_STORAGE === "local") {
    return readFile(join(localRoot, objectKey));
  }
  const out = await getS3().send(
    new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }),
  );
  const bytes = await out.Body?.transformToByteArray();
  if (!bytes) throw new Error("Empty object body");
  return Buffer.from(bytes);
}

export async function headCiphertextObject(objectKey: string): Promise<{ size: number } | null> {
  try {
    if (env.MEDIA_STORAGE === "local") {
      const path = join(localRoot, objectKey);
      await access(path);
      const buf = await readFile(path);
      return { size: buf.length };
    }
    const out = await getS3().send(
      new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }),
    );
    return { size: Number(out.ContentLength ?? 0) };
  } catch {
    return null;
  }
}

export async function deleteCiphertextObject(objectKey: string): Promise<void> {
  try {
    if (env.MEDIA_STORAGE === "local") {
      await unlink(join(localRoot, objectKey));
      return;
    }
    await getS3().send(
      new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }),
    );
  } catch {
    // best-effort
  }
}

/** Short-lived download URL for S3; local mode returns API-relative blob path token. */
export async function createDownloadUrl(objectKey: string, mediaId: string): Promise<{
  download_url: string;
  expires_at: string;
  mode: "s3" | "api";
}> {
  const expiresAt = new Date(Date.now() + env.MEDIA_UPLOAD_URL_TTL_SECONDS * 1000);
  if (env.MEDIA_STORAGE === "local") {
    return {
      download_url: `/v1/media/${mediaId}/content`,
      expires_at: expiresAt.toISOString(),
      mode: "api",
    };
  }
  const url = await getSignedUrl(
    getS3(),
    new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }),
    { expiresIn: env.MEDIA_UPLOAD_URL_TTL_SECONDS },
  );
  return { download_url: url, expires_at: expiresAt.toISOString(), mode: "s3" };
}

export async function createUploadUrl(objectKey: string, mediaId: string): Promise<{
  upload_url: string;
  expires_at: string;
  mode: "s3" | "api";
}> {
  const expiresAt = new Date(Date.now() + env.MEDIA_UPLOAD_URL_TTL_SECONDS * 1000);
  // Prefer authenticated API upload so clients never need storage credentials,
  // and tests work without MinIO CORS/presign.
  if (env.MEDIA_STORAGE === "local") {
    return {
      upload_url: `/v1/media/${mediaId}/content`,
      expires_at: expiresAt.toISOString(),
      mode: "api",
    };
  }
  const url = await getSignedUrl(
    getS3(),
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey,
      ContentType: "application/octet-stream",
    }),
    { expiresIn: env.MEDIA_UPLOAD_URL_TTL_SECONDS },
  );
  return { upload_url: url, expires_at: expiresAt.toISOString(), mode: "s3" };
}

export function sha256Base64Url(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("base64url");
}

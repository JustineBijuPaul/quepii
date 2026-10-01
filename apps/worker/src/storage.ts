/**
 * Ciphertext object deletion for workers (Module 28/30).
 * Mirrors API object-storage delete — never decrypts.
 */
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { env as EnvType } from "./env.js";

let s3: S3Client | null = null;

export async function deleteCiphertextObject(
  env: typeof EnvType,
  objectKey: string,
): Promise<void> {
  try {
    if (env.MEDIA_STORAGE === "local") {
      const root = env.MEDIA_LOCAL_DIR ?? join(tmpdir(), "quepii-media", env.S3_BUCKET);
      await unlink(join(root, objectKey));
      return;
    }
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
    await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }));
  } catch {
    // best-effort — missing object is success for idempotent cleanup
  }
}

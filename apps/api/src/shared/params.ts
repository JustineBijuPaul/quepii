import { z } from "zod";
import { AppError, ErrorCodes } from "@quepii/shared";

const uuidSchema = z.string().uuid();

/** Fail closed on malformed resource IDs before they hit the database. */
export function parseUuidParam(value: string, name = "id"): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, `Invalid ${name}.`, 400);
  }
  return parsed.data;
}

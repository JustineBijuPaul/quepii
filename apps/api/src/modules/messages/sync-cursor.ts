import { AppError, ErrorCodes } from "@quepii/shared";

export interface SyncCursorPayload {
  v: 1;
  /** ISO timestamp of server_received_at bound */
  t: string;
  /** message id bound */
  i: string;
  /** optional conversation scope; omit for global sync */
  c?: string;
}

/**
 * Opaque sync cursors — clients must not construct these manually.
 * Internally: base64url(JSON({v,t,i,c?})).
 */
export function encodeSyncCursor(payload: SyncCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeSyncCursor(token: string, expectedConversationId?: string): SyncCursorPayload {
  try {
    const raw = Buffer.from(token, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as SyncCursorPayload;
    if (parsed.v !== 1 || typeof parsed.t !== "string" || typeof parsed.i !== "string") {
      throw new Error("shape");
    }
    // Reject cross-conversation cursor reuse
    if (expectedConversationId) {
      if (parsed.c && parsed.c !== expectedConversationId) {
        throw new AppError(
          ErrorCodes.SYNC_CURSOR_INVALID,
          "Cursor is not valid for this conversation.",
          400,
        );
      }
    }
    return parsed;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(ErrorCodes.SYNC_CURSOR_INVALID, "Sync cursor is invalid.", 400);
  }
}

/** Legacy `ts|uuid` cursors still accepted for one release. */
export function parseAnyCursor(
  cursor: string | undefined,
  expectedConversationId?: string,
): { t: string; i: string } | null {
  if (!cursor) return null;
  if (cursor.includes("|") && !cursor.startsWith("ey")) {
    const [t, i] = cursor.split("|");
    if (!t || !i) {
      throw new AppError(ErrorCodes.SYNC_CURSOR_INVALID, "Sync cursor is invalid.", 400);
    }
    return { t, i };
  }
  const decoded = decodeSyncCursor(cursor, expectedConversationId);
  return { t: decoded.t, i: decoded.i };
}

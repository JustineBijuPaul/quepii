/** Pure idle check. Absolute expiry is enforced separately via sessions.expires_at. */
export function sessionIdleExpired(
  lastUsedAt: Date | null,
  now: Date,
  idleSeconds: number,
): boolean {
  if (!lastUsedAt) return false;
  return now.getTime() - lastUsedAt.getTime() > idleSeconds * 1000;
}

/** Pure helpers for Module 55 — no React Native imports. */

export function privacySafeNotificationCopy(
  mode: "full" | "generic" | "hidden",
  type: string,
): { title: string; body: string } | null {
  if (mode === "hidden") return null;
  switch (type) {
    case "NEW_MESSAGE":
      return { title: "Quepii", body: "New message" };
    case "NEW_REACTION":
      return { title: "Quepii", body: "New reaction" };
    case "SNAP_RECEIVED":
      return { title: "Quepii", body: "New Snap" };
    case "INCOMING_CALL":
      return { title: "Quepii", body: "Incoming call" };
    default:
      return { title: "Quepii", body: "New activity" };
  }
}

export function routeForNotificationData(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null;
  const type = String(data.type ?? data.event_type ?? "");
  if (type === "NEW_MESSAGE" || type === "NEW_REACTION" || type === "SNAP_RECEIVED") {
    return "/chat";
  }
  if (type === "CONNECTION" || type === "INVITE") return "/connect";
  if (type === "INCOMING_CALL") return "/chat";
  return null;
}

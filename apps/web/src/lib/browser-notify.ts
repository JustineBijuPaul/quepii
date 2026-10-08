const ALLOWED = new Set([
  "New message",
  "New voice message",
  "New snap",
  "Incoming call",
  "New activity",
]);

/** OS notification only when this tab is in the background. No message text. */
export function notifyIfBackground(body: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (!document.hidden) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const safe = ALLOWED.has(body) ? body : "New activity";
  const note = new Notification("Quepii", {
    body: safe,
    tag: safe === "Incoming call" ? "quepii-call" : "quepii-message",
  });
  note.onclick = () => {
    window.focus();
    note.close();
  };
}

export async function registerNotificationWorker(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}

/* Privacy-safe push. Only generic labels and same-site paths. */
const ALLOWED_BODIES = new Set([
  "New message",
  "New voice message",
  "New snap",
  "Incoming call",
  "New activity",
]);

function safePath(value) {
  if (typeof value !== "string") return "/chat";
  const path = value.split("?")[0];
  if (
    path === "/chat" ||
    path === "/connect" ||
    path === "/devices" ||
    path === "/settings" ||
    path.startsWith("/connect/")
  ) {
    return path;
  }
  return "/chat";
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const body = ALLOWED_BODIES.has(data.body) ? data.body : "New activity";
  event.waitUntil(
    self.registration.showNotification("Quepii", {
      body,
      tag: data.type === "CALL_INCOMING" ? "quepii-call" : "quepii-message",
      data: { path: safePath(data.path || "/chat") },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = safePath(event.notification.data && event.notification.data.path);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client) {
          client.navigate(path);
          return client.focus();
        }
      }
      return self.clients.openWindow(path);
    }),
  );
});

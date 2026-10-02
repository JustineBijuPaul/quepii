export type BootRoute =
  | { name: "auth" }
  | { name: "profile" }
  | { name: "connect"; pendingToken?: string }
  | { name: "chat" };

export function hrefForBoot(route: BootRoute): string {
  switch (route.name) {
    case "auth":
      return "/auth";
    case "profile":
      return "/profile";
    case "connect":
      return route.pendingToken
        ? `/connect?token=${encodeURIComponent(route.pendingToken)}`
        : "/connect";
    case "chat":
      return "/chat";
  }
}

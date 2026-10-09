import { radius, space } from "@quepii/tokens";

/** Conversation palette from the mobile reference. Shared accent stays in @quepii/tokens. */
export const chatDark = {
  bg: "#3f2416",
  bar: "#4a2c1c",
  bubble: "#c4b5a4",
  bubbleInk: "#1c140e",
  icon: "#f7f4ef",
  presenceOff: "#d23b3b",
  presenceOn: "#3ecf8e",
} as const;

export const chatLight = {
  bg: "#ffffff",
  bar: "#ffffff",
  bubble: "#d5dde6",
  bubbleInk: "#1a1d22",
  icon: "#111111",
  presenceOff: "#d23b3b",
  presenceOn: "#1f7a4d",
} as const;

export const colors = {
  bg: chatDark.bg,
  surface: chatDark.bubble,
  border: "rgba(255,255,255,0.28)",
  ink: chatDark.icon,
  muted: "#e7d7c8",
  accent: chatDark.bubble,
  accentInk: chatDark.bubbleInk,
  danger: "#ffb4b4",
  warn: "#f0d7a4",
} as const;

export const layout = {
  space,
  radius,
  minTouch: 44,
} as const;

import { color, radius, space } from "@quepii/tokens";

/** Mobile uses the shared dark palette. Light tokens exist in @quepii/tokens for web. */
export const colors = {
  bg: color.bg0,
  surface: color.surface,
  border: color.border,
  ink: color.ink,
  muted: color.inkMuted,
  accent: color.accent,
  accentInk: color.accentInk,
  danger: color.danger,
  warn: color.warn,
} as const;

export const layout = {
  space,
  radius,
  minTouch: 44,
} as const;

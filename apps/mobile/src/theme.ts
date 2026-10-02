import { color, radius, space } from "@quepii/tokens";

/** Module 90 — mobile theme derived from shared tokens. */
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

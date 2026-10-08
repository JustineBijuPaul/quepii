/**
 * Module 90 — shared Quepii design tokens (web CSS vars + mobile theme).
 * Keep packages/ui/src/styles.css :root values in sync with these colors.
 */

export const color = {
  bg0: "#0f1419",
  bg1: "#1a222c",
  bg2: "#243040",
  ink: "#f2efe8",
  inkMuted: "#a8b0b8",
  accent: "#3ecf8e",
  accentDim: "#2a9d6a",
  accentInk: "#06140d",
  danger: "#e85d5d",
  warn: "#e0a354",
  success: "#3ecf8e",
  info: "#6eb6ff",
  border: "rgba(255,255,255,0.12)",
  surface: "rgba(255,255,255,0.04)",
  disabled: "rgba(255,255,255,0.35)",
} as const;

/** Warm paper theme. Designed separately from the dark palette, not an inversion. */
export const colorLight = {
  bg0: "#f4f0e8",
  bg1: "#fffdf8",
  bg2: "#e7e1d6",
  ink: "#1c1915",
  inkMuted: "#5e584f",
  accent: "#1f7a4d",
  accentDim: "#16633e",
  accentInk: "#f7f4ee",
  danger: "#9f2d2d",
  warn: "#8a5a12",
  success: "#1f7a4d",
  info: "#1d4e89",
  border: "rgba(28, 25, 21, 0.12)",
  surface: "rgba(28, 25, 21, 0.04)",
  disabled: "rgba(28, 25, 21, 0.35)",
} as const;

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 24,
  6: 32,
  7: 40,
  8: 48,
} as const;

export const radius = {
  xs: 6,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  display: "Fraunces, Iowan Old Style, Georgia, serif",
  body: "Figtree, Segoe UI, system-ui, sans-serif",
  /** Native stack — platform fonts for RN */
  nativeBody: "System",
} as const;

export const motion = {
  instantMs: 80,
  fastMs: 140,
  normalMs: 220,
  slowMs: 320,
  easeStandard: "cubic-bezier(0.2, 0, 0, 1)",
  reduced: false,
} as const;

export const shadow = {
  none: "none",
  subtle: "0 1px 2px rgba(0,0,0,0.18)",
  card: "0 8px 24px rgba(0,0,0,0.18)",
  modal: "0 24px 64px rgba(0,0,0,0.28)",
} as const;

/** Delivery / security labels — same wording on web + mobile */
export const copy = {
  delivery: {
    sending: "Sending",
    queued: "Offline · queued",
    retrying: "Retrying",
    failed: "Failed",
    sent: "Sent",
    delivered: "Delivered",
    read: "Read",
  },
  security: {
    encrypted: "End-to-end encrypted",
    sessionExpired: "Session expired — sign in again",
    deviceRevoked: "This device was revoked",
    offline: "You're offline",
  },
} as const;

export const tokens = { color, colorLight, space, radius, typography, motion, shadow, copy } as const;
export type QuepiiTokens = typeof tokens;

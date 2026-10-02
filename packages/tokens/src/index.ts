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

export const space = {
  1: 4,
  2: 8,
  3: 16,
  4: 24,
  5: 40,
} as const;

export const radius = {
  sm: 8,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const typography = {
  display: "Fraunces, Iowan Old Style, Georgia, serif",
  body: "Figtree, Segoe UI, system-ui, sans-serif",
  /** Native stack — platform fonts for RN */
  nativeBody: "System",
} as const;

export const motion = {
  fastMs: 120,
  normalMs: 220,
  reduced: false,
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

export const tokens = { color, space, radius, typography, motion, copy } as const;
export type QuepiiTokens = typeof tokens;

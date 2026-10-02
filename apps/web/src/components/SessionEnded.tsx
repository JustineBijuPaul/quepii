"use client";

import { Button, Panel } from "@quepii/ui";

type Props = {
  reason?: "SESSION_EXPIRED" | "SESSION_REVOKED" | "DEVICE_REVOKED" | string;
  onContinue: () => void;
};

/** Module 64 — Secure session-ended screen (no chat content visible). */
export function SessionEnded({ reason, onContinue }: Props) {
  const title =
    reason === "DEVICE_REVOKED" || reason === "SESSION_REVOKED"
      ? "This device no longer has access"
      : "Your session has expired";
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "1.5rem",
        background: "var(--qp-bg, #0f1419)",
      }}
    >
      <Panel title={title}>
        <p style={{ color: "var(--qp-ink-muted)" }}>
          For your privacy, protected conversation content is no longer available on this device.
          Sign in again to continue.
        </p>
        <Button type="button" onClick={onContinue}>
          Sign in
        </Button>
      </Panel>
    </main>
  );
}

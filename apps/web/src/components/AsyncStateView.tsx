"use client";

import { Button } from "@quepii/ui";
import type { AsyncUiState } from "@/lib/user-facing-error";

type Props = {
  state: AsyncUiState;
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
};

const DEFAULTS: Partial<Record<AsyncUiState, { title: string; description: string }>> = {
  loading: { title: "Loading", description: "Just a moment…" },
  empty: {
    title: "No conversations yet",
    description: "Connect with your partner to start messaging.",
  },
  offline: {
    title: "You're offline",
    description: "Messages will be sent when you're back online.",
  },
  failed: {
    title: "Something went wrong",
    description: "Your data is safe. Try again when you're ready.",
  },
  retrying: { title: "Retrying", description: "Hang tight…" },
  unauthorized: {
    title: "Session expired",
    description: "Sign in again to continue.",
  },
  forbidden: {
    title: "Access denied",
    description: "You don't have permission for that.",
  },
  rate_limited: {
    title: "Slow down",
    description: "Wait a moment, then try again.",
  },
  server_error: {
    title: "Quepii is unavailable",
    description: "Try again in a moment.",
  },
};

/**
 * Shared loading / empty / offline / error presentation (Module 47).
 */
export function AsyncStateView({
  state,
  title,
  description,
  onRetry,
  retryLabel = "Try again",
}: Props) {
  if (state === "idle" || state === "success") return null;
  const defaults = DEFAULTS[state];
  const heading = title ?? defaults?.title ?? "Status";
  const body = description ?? defaults?.description ?? "";
  const live = state === "loading" || state === "retrying" ? "polite" : "assertive";

  return (
    <div
      role={state === "failed" || state === "server_error" ? "alert" : "status"}
      aria-live={live}
      style={{
        padding: "0.85rem 1rem",
        borderRadius: 12,
        background: "rgba(0,0,0,0.22)",
        marginBottom: "0.75rem",
      }}
    >
      <strong style={{ display: "block", marginBottom: "0.25rem" }}>{heading}</strong>
      {body ? (
        <p style={{ margin: 0, color: "var(--qp-ink-muted)", fontSize: "0.9rem" }}>{body}</p>
      ) : null}
      {onRetry && (state === "failed" || state === "offline" || state === "server_error" || state === "rate_limited") ? (
        <div style={{ marginTop: "0.65rem" }}>
          <Button type="button" variant="ghost" onClick={onRetry} aria-label={retryLabel}>
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function OfflineBanner({ online }: { online: boolean }) {
  if (online) return null;
  return (
    <AsyncStateView
      state="offline"
      title="You're offline"
      description="Messages will be sent when you're back online."
    />
  );
}

"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { BrandMark, Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { userFacingMessage } from "@/lib/user-facing-error";

const GENERIC =
  "If an account matches the information provided, recovery instructions will be sent.";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [debugToken, setDebugToken] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.requestPasswordReset(email.trim());
      setDone(true);
      // Dev-only helper — never show recovery tokens in production builds.
      if (process.env.NODE_ENV !== "production" && result.debug_token) {
        setDebugToken(result.debug_token);
      }
    } catch (err) {
      setError(userFacingMessage(err, "Unable to start recovery. Try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      id="main"
      style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}
    >
      <Panel title="Reset password">
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.25rem" }}>
          <BrandMark size={36} />
          <strong style={{ fontFamily: "var(--qp-font-display)", fontSize: "1.35rem" }}>Quepii</strong>
        </div>

        {done ? (
          <div style={{ display: "grid", gap: "0.75rem" }}>
            <p style={{ margin: 0, color: "var(--qp-ink)" }}>{GENERIC}</p>
            <p style={{ margin: 0, color: "var(--qp-ink-muted)", fontSize: "0.9rem" }}>
              Resetting your account password does not recover end-to-end encryption keys.
              You will need to sign in again on each device.
            </p>
            {debugToken ? (
              <p style={{ margin: 0, fontSize: "0.85rem" }}>
                Dev token:{" "}
                <Link href={`/auth/reset?token=${encodeURIComponent(debugToken)}`}>Continue reset</Link>
              </p>
            ) : null}
            <Link href="/auth" style={{ color: "var(--qp-ink-muted)" }}>
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.75rem" }} aria-busy={loading}>
            <TextField
              label="Email"
              type="email"
              placeholder="you@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
            {error ? (
              <p role="alert" style={{ color: "var(--qp-danger)", margin: 0 }}>
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={loading} aria-disabled={loading}>
              {loading ? "Sending…" : "Send recovery link"}
            </Button>
            <Link href="/auth" style={{ color: "var(--qp-ink-muted)", fontSize: "0.9rem" }}>
              Back to sign in
            </Link>
          </form>
        )}
      </Panel>
    </main>
  );
}

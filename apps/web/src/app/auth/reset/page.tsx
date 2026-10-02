"use client";

import { type FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark, Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { userFacingMessage } from "@/lib/user-facing-error";

function queryToken(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("token") ?? "";
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [e2eeNote, setE2eeNote] = useState<string | null>(null);

  useEffect(() => {
    setToken(queryToken());
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (!token || token.length < 32) {
      setError("This reset link is invalid or incomplete.");
      return;
    }

    setLoading(true);
    try {
      const result = await api.confirmPasswordReset(token, password);
      setE2eeNote(result.e2ee_note);
      setDone(true);
    } catch (err) {
      const msg = userFacingMessage(err, "Reset link is invalid or expired.");
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      id="main"
      style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}
    >
      <Panel title={done ? "Password updated" : "Choose a new password"}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.25rem" }}>
          <BrandMark size={36} />
          <strong style={{ fontFamily: "var(--qp-font-display)", fontSize: "1.35rem" }}>Quepii</strong>
        </div>

        {done ? (
          <div style={{ display: "grid", gap: "0.75rem" }}>
            <p style={{ margin: 0 }}>Your password was changed. All sessions were signed out.</p>
            {e2eeNote ? (
              <p style={{ margin: 0, color: "var(--qp-ink-muted)", fontSize: "0.9rem" }}>{e2eeNote}</p>
            ) : null}
            <Button type="button" onClick={() => router.replace("/auth")}>
              Sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.75rem" }} aria-busy={loading}>
            {!token ? (
              <p role="alert" style={{ color: "var(--qp-danger)", margin: 0 }}>
                Missing reset token. Open the link from your email, or request a new one.
              </p>
            ) : null}
            <TextField
              label="New password"
              type="password"
              placeholder="At least 12 characters"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <TextField
              label="Confirm password"
              type="password"
              placeholder="Repeat new password"
              required
              minLength={12}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
            />
            {error ? (
              <p role="alert" style={{ color: "var(--qp-danger)", margin: 0 }}>
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={loading || !token} aria-disabled={loading || !token}>
              {loading ? "Updating…" : "Update password"}
            </Button>
            <Link href="/auth/forgot" style={{ color: "var(--qp-ink-muted)", fontSize: "0.9rem" }}>
              Request a new link
            </Link>
          </form>
        )}
      </Panel>
    </main>
  );
}

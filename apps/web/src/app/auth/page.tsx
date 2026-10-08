"use client";

import { type FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandMark, Button, Panel, TextField } from "@quepii/ui";
import { ApkDownloadCard } from "@/components/ApkDownloadCard";
import { api } from "@/lib/api";
import {
  rememberPendingInvite,
  safePostAuthPath,
  setAuthState,
  takePendingInvite,
} from "@/lib/auth-state";
import { bootstrapWebSession, captureInviteFromLocation } from "@/lib/bootstrap";
import { bindDeviceId, loadOrCreateDeviceKeys, wipeDeviceKeys } from "@/lib/keystore";
import { setSession } from "@/lib/session";
import { userFacingMessage } from "@/lib/user-facing-error";
import { SessionEnded } from "@/components/SessionEnded";

function queryParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

function errorCode(err: unknown): { status?: number; code?: string } {
  if (!err || typeof err !== "object") return {};
  const e = err as { status?: number; code?: string };
  return { status: e.status, code: e.code };
}

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [sessionEnded, setSessionEnded] = useState<string | null>(null);

  useEffect(() => {
    captureInviteFromLocation();
    const ended =
      queryParam("ended") === "1"
        ? sessionStorage.getItem("quepii_session_ended") ?? "SESSION_EXPIRED"
        : null;
    if (ended) {
      sessionStorage.removeItem("quepii_session_ended");
      setSessionEnded(ended);
      setBooting(false);
      return;
    }
    const next = queryParam("next");
    const token = queryParam("token");
    if (token) rememberPendingInvite(token);
    void bootstrapWebSession(next).then((boot) => {
      if (boot.authenticated) {
        router.replace(boot.route);
        return;
      }
      setBooting(false);
    });
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setAuthState("AUTHENTICATING");
    try {
      let alreadyExists = false;
      if (mode === "register") {
        try {
          await api.register({ email, password, display_name: displayName || undefined });
        } catch (err) {
          const { status, code } = errorCode(err);
          if (status !== 409 && code !== "CONFLICT") throw err;
          alreadyExists = true;
        }
      }
      const keys = await loadOrCreateDeviceKeys();
      let result;
      const loginWith = async (payload: typeof keys.publicDevicePayload) =>
        api.login({
          email,
          password,
          device: {
            platform: "web",
            device_name: "Quepii Web",
            ...payload,
          },
        });
      try {
        result = await loginWith(keys.publicDevicePayload);
      } catch (err) {
        const { status, code } = errorCode(err);
        const message = err instanceof Error ? err.message : "";
        const replacedDevice =
          code === "DEVICE_REVOKED" || message.includes("another account");
        if (replacedDevice) {
          await wipeDeviceKeys();
          const fresh = await loadOrCreateDeviceKeys();
          result = await loginWith(fresh.publicDevicePayload);
        } else if (alreadyExists) {
          setMode("login");
          setAuthState("ERROR");
          setError(
            "This email already has an account, and that password didn't match. Sign in, or use Forgot password.",
          );
          return;
        } else if (status) {
          throw err;
        } else {
          throw err;
        }
      }
      await bindDeviceId(result.device.id);
      setSession(result.session.access_token);
      setAuthState("AUTHENTICATED");

      const pending = takePendingInvite();
      const next = queryParam("next");
      if (pending) {
        router.replace(`/connect?token=${encodeURIComponent(pending)}`);
      } else if (mode === "register") {
        router.replace("/connect");
      } else {
        router.replace(safePostAuthPath(next));
      }
    } catch (err) {
      setAuthState("ERROR");
      setError(userFacingMessage(err, "Authentication failed"));
    } finally {
      setLoading(false);
    }
  }

  if (booting) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <p style={{ color: "var(--qp-ink-muted)" }}>Restoring session…</p>
      </main>
    );
  }

  if (sessionEnded) {
    return (
      <SessionEnded
        reason={sessionEnded}
        onContinue={() => {
          setSessionEnded(null);
          router.replace("/auth");
        }}
      />
    );
  }

  return (
    <main
      id="main"
      style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}
    >
      <Panel title={mode === "register" ? "Create your space" : "Welcome back"}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.25rem" }}>
          <BrandMark size={36} />
          <strong style={{ fontFamily: "var(--qp-font-display)", fontSize: "1.35rem" }}>Quepii</strong>
        </div>
        <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.75rem" }} aria-busy={loading}>
          {mode === "register" ? (
            <TextField
              label="Display name"
              placeholder="Optional display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="nickname"
            />
          ) : null}
          <TextField
            label="Email"
            type="email"
            placeholder="you@example.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
          <TextField
            label="Password"
            type="password"
            placeholder="At least 8 characters"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
          />
          {mode === "register" ? (
            <p style={{ color: "var(--qp-ink-muted)", margin: 0, fontSize: "0.9rem" }}>
              After signup you’ll get an invite link to connect your partner.
            </p>
          ) : null}
          {error ? (
            <p role="alert" style={{ color: "var(--qp-danger)", margin: 0 }}>
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={loading} aria-disabled={loading}>
            {loading ? "Working…" : mode === "register" ? "Create account & get invite" : "Sign in"}
          </Button>
        </form>
        <button
          type="button"
          onClick={() => setMode(mode === "register" ? "login" : "register")}
          style={{
            marginTop: "1rem",
            background: "none",
            border: "none",
            color: "var(--qp-ink-muted)",
            cursor: "pointer",
            textDecoration: "underline",
          }}
        >
          {mode === "register" ? "Already have an account? Sign in" : "Need an account? Register"}
        </button>
        {mode === "login" ? (
          <a
            href="/auth/forgot"
            style={{
              display: "block",
              marginTop: "0.75rem",
              color: "var(--qp-ink-muted)",
              fontSize: "0.9rem",
            }}
          >
            Forgot password?
          </a>
        ) : null}
        <ApkDownloadCard />
      </Panel>
    </main>
  );
}

"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateSignedPreKey,
} from "@quepii/crypto";
import { BrandMark, Button, Panel, TextField } from "@quepii/ui";
import { ApkDownloadCard } from "@/components/ApkDownloadCard";
import { api } from "@/lib/api";
import { setSession } from "@/lib/session";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === "register") {
        await api.register({ email, password, display_name: displayName || undefined });
      }
      const identity = generateIdentityKeyPair();
      // Private identity key stays in memory for this session bootstrap only.
      // Production: persist via Web Crypto / IndexedDB wrapped with WebAuthn.
      const signed = generateSignedPreKey(identity.privateKey, 1);
      const result = await api.login({
        email,
        password,
        device: {
          platform: "web",
          device_name: "Quepii Web",
          identity_key: {
            algorithm: identity.algorithm,
            public_key: encodePublicKey(identity.publicKey),
          },
          signed_pre_key: {
            key_id: signed.keyId,
            public_key: encodePublicKey(signed.publicKey),
            signature: encodePublicKey(signed.signature),
          },
        },
      });
      setSession(result.session.access_token, result.session.refresh_token);
      router.push("/connect");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
      <Panel title={mode === "register" ? "Create your space" : "Welcome back"}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.25rem" }}>
          <BrandMark size={36} />
          <strong style={{ fontFamily: "var(--qp-font-display)", fontSize: "1.35rem" }}>Quepii</strong>
        </div>
        <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.75rem" }}>
          {mode === "register" ? (
            <TextField
              placeholder="Display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="nickname"
            />
          ) : null}
          <TextField
            type="email"
            placeholder="Email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
          <TextField
            type="password"
            placeholder="Password (12+ characters)"
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
          />
          {error ? <p style={{ color: "var(--qp-danger)", margin: 0 }}>{error}</p> : null}
          <Button type="submit" disabled={loading}>
            {loading ? "Working…" : mode === "register" ? "Create account" : "Sign in"}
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
        <ApkDownloadCard />
      </Panel>
    </main>
  );
}

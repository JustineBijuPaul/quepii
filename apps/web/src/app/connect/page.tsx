"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/session";

export default function ConnectPage() {
  const router = useRouter();
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [redeemToken, setRedeemToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState<string | null>(null);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/auth");
      return;
    }
    api
      .getConnection()
      .then((c) => {
        if ("id" in c && c.id) {
          setPartnerName(c.partner.display_name ?? c.partner.username ?? "Partner");
        }
      })
      .catch(() => undefined);
  }, [router]);

  async function createInvite() {
    setError(null);
    try {
      const invite = await api.createInvite();
      setInviteToken(invite.token);
      setExpiresAt(invite.expires_at);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create invite");
    }
  }

  async function redeem(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const connection = await api.redeemInvite(redeemToken.trim());
      setPartnerName(connection.partner.display_name ?? "Partner");
      router.push("/chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not redeem invite");
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
      <Panel title="Connect your partner">
        <p style={{ color: "var(--qp-ink-muted)", marginTop: 0 }}>
          Quepii allows exactly one active partner connection. Share a short-lived invite, or redeem
          one you received.
        </p>
        {partnerName ? (
          <div style={{ marginBottom: "1rem" }}>
            <p>
              Connected with <strong>{partnerName}</strong>
            </p>
            <Button onClick={() => router.push("/chat")}>Open chat</Button>
          </div>
        ) : null}
        <div style={{ display: "grid", gap: "1rem" }}>
          <Button onClick={createInvite}>Generate invite link token</Button>
          {inviteToken ? (
            <div
              style={{
                padding: "0.85rem",
                borderRadius: "var(--qp-radius)",
                background: "rgba(0,0,0,0.25)",
                wordBreak: "break-all",
                fontSize: "0.85rem",
              }}
            >
              <div>{inviteToken}</div>
              {expiresAt ? (
                <div style={{ color: "var(--qp-ink-muted)", marginTop: "0.5rem" }}>
                  Expires {new Date(expiresAt).toLocaleString()}
                </div>
              ) : null}
            </div>
          ) : null}
          <form onSubmit={redeem} style={{ display: "grid", gap: "0.75rem" }}>
            <TextField
              placeholder="Paste invite token"
              value={redeemToken}
              onChange={(e) => setRedeemToken(e.target.value)}
              required
            />
            <Button type="submit" variant="ghost">
              Redeem invite
            </Button>
          </form>
          {error ? <p style={{ color: "var(--qp-danger)" }}>{error}</p> : null}
        </div>
      </Panel>
    </main>
  );
}

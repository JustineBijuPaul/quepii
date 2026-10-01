"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/session";

/**
 * QR encodes only the one-time invite token (no passwords, keys, or session tokens).
 */
export default function ConnectPage() {
  const router = useRouter();
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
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

    const params = new URLSearchParams(window.location.search);
    const tokenFromUrl = params.get("token");
    if (tokenFromUrl) setRedeemToken(tokenFromUrl);
  }, [router]);

  async function createInvite() {
    setError(null);
    try {
      const invite = await api.createInvite();
      setInviteToken(invite.token);
      setExpiresAt(invite.expires_at);
      const payload = JSON.stringify({
        v: 1,
        type: "quepii.connection.invite",
        token: invite.token,
      });
      setQrDataUrl(await QRCode.toDataURL(payload, { margin: 1, width: 220 }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create invite");
    }
  }

  async function redeem(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      let token = redeemToken.trim();
      try {
        const parsed = JSON.parse(token) as { token?: string };
        if (parsed?.token) token = parsed.token;
      } catch {
        // plain token
      }
      const connection = await api.redeemInvite(token);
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
          <Button onClick={createInvite}>Generate invite QR / token</Button>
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
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="Connection invite QR code"
                  style={{ display: "block", margin: "0 auto 0.75rem", borderRadius: 8 }}
                />
              ) : null}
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
              placeholder="Paste invite token or QR JSON"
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

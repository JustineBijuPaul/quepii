"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { rememberPendingInvite } from "@/lib/auth-state";
import { getAccessToken } from "@/lib/session";
import { userFacingMessage } from "@/lib/user-facing-error";

type ConnectUiState =
  | "LOADING"
  | "NO_PARTNER"
  | "INVITE_CREATED"
  | "CONNECTED"
  | "ERROR";

/**
 * Module 61 — Web couple connection.
 * QR encodes only the one-time invite token (no passwords, keys, or session tokens).
 */
export default function ConnectPage() {
  const router = useRouter();
  const [uiState, setUiState] = useState<ConnectUiState>("LOADING");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [redeemToken, setRedeemToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const tokenFromUrl =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("token")
        : null;
    if (!getAccessToken()) {
      if (tokenFromUrl) rememberPendingInvite(tokenFromUrl);
      const next = tokenFromUrl
        ? `/connect?token=${encodeURIComponent(tokenFromUrl)}`
        : "/connect";
      router.replace(`/auth?next=${encodeURIComponent(next)}`);
      return;
    }
    if (tokenFromUrl) {
      setRedeemToken(tokenFromUrl);
      rememberPendingInvite(tokenFromUrl);
    }
    api
      .getConnection()
      .then((c) => {
        if ("id" in c && c.id) {
          setPartnerName(c.partner.display_name ?? c.partner.username ?? "Partner");
          setUiState("CONNECTED");
        } else {
          setUiState("NO_PARTNER");
        }
      })
      .catch(() => setUiState("NO_PARTNER"));
  }, [router]);

  async function createInvite() {
    if (busy) return;
    setBusy(true);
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
      setUiState("INVITE_CREATED");
    } catch (err) {
      setError(userFacingMessage(err, "Could not create invite"));
      setUiState("ERROR");
    } finally {
      setBusy(false);
    }
  }

  async function cancelInvite() {
    setBusy(true);
    setError(null);
    try {
      await api.cancelInvite();
      setInviteToken(null);
      setExpiresAt(null);
      setQrDataUrl(null);
      setUiState("NO_PARTNER");
    } catch (err) {
      setError(userFacingMessage(err, "Could not cancel invite"));
    } finally {
      setBusy(false);
    }
  }

  async function redeem(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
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
      rememberPendingInvite(null);
      setPartnerName(connection.partner.display_name ?? "Partner");
      setUiState("CONNECTED");
      router.push("/chat");
    } catch (err) {
      setError(userFacingMessage(err, "Could not redeem invite"));
      setUiState("ERROR");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!window.confirm("Disconnect partner? Chat will no longer be available until you reconnect.")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.disconnect();
      setPartnerName(null);
      setUiState("NO_PARTNER");
    } catch (err) {
      setError(userFacingMessage(err, "Could not disconnect"));
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!inviteToken) return;
    try {
      await navigator.clipboard.writeText(inviteToken);
    } catch {
      setError("Clipboard unavailable — copy the token manually.");
    }
  }

  if (uiState === "LOADING") {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <p style={{ color: "var(--qp-ink-muted)" }}>Loading connection…</p>
      </main>
    );
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
      <Panel title="Connect your partner">
        <p style={{ color: "var(--qp-ink-muted)", marginTop: 0 }}>
          Quepii allows exactly one active partner connection. Share a short-lived invite, or redeem
          one you received.
        </p>
        {uiState === "CONNECTED" && partnerName ? (
          <div style={{ marginBottom: "1rem", display: "grid", gap: "0.75rem" }}>
            <p>
              Connected with <strong>{partnerName}</strong>
            </p>
            <Button onClick={() => router.push("/chat")}>Open chat</Button>
            <Button variant="danger" disabled={busy} onClick={() => void disconnect()}>
              Disconnect partner
            </Button>
          </div>
        ) : null}
        {uiState !== "CONNECTED" ? (
          <div style={{ display: "grid", gap: "1rem" }}>
            <Button onClick={() => void createInvite()} disabled={busy}>
              {busy ? "Working…" : "Generate invite QR / token"}
            </Button>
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
                <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", flexWrap: "wrap" }}>
                  <Button type="button" variant="ghost" onClick={() => void copyInvite()}>
                    Copy token
                  </Button>
                  <Button type="button" variant="danger" disabled={busy} onClick={() => void cancelInvite()}>
                    Cancel invite
                  </Button>
                </div>
              </div>
            ) : null}
            <form onSubmit={redeem} style={{ display: "grid", gap: "0.75rem" }}>
              <TextField
                placeholder="Paste invite token or QR JSON"
                value={redeemToken}
                onChange={(e) => setRedeemToken(e.target.value)}
                required
              />
              <Button type="submit" variant="ghost" disabled={busy}>
                Redeem invite
              </Button>
            </form>
          </div>
        ) : null}
        {error ? (
          <p style={{ color: "var(--qp-danger)" }} role="alert">
            {error}
          </p>
        ) : null}
      </Panel>
    </main>
  );
}

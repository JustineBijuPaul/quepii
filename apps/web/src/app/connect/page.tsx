"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Button, Panel, TextField } from "@quepii/ui";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { rememberPendingInvite } from "@/lib/auth-state";
import { getAccessToken } from "@/lib/session";
import { userFacingMessage } from "@/lib/user-facing-error";

type ConnectUiState =
  | "LOADING"
  | "NO_PARTNER"
  | "INVITE_CREATED"
  | "PENDING_APPROVAL"
  | "WAITING_ON_PARTNER"
  | "CONNECTED"
  | "ERROR";

type PublicUser = {
  id: string;
  display_name?: string | null;
  username?: string | null;
};

/**
 * Couple connection: invite → partner requests → creator approves.
 */
export default function ConnectPage() {
  const router = useRouter();
  const [uiState, setUiState] = useState<ConnectUiState>("LOADING");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [invitationId, setInvitationId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [redeemToken, setRedeemToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [requester, setRequester] = useState<PublicUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const autoInviteTried = useRef(false);

  const labelOf = (u: PublicUser | null | undefined) =>
    u?.display_name?.trim() || u?.username || "Partner";

  const applyInviteVisuals = useCallback(async (token: string, url: string, exp: string) => {
    setInviteToken(token);
    setInviteUrl(url);
    setExpiresAt(exp);
    const payload = JSON.stringify({
      v: 1,
      type: "quepii.connection.invite",
      token,
    });
    setQrDataUrl(await QRCode.toDataURL(payload, { margin: 1, width: 220 }));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const c = await api.getConnection();
      if ("id" in c && c.id) {
        setPartnerName(labelOf(c.partner));
        setUiState("CONNECTED");
        rememberPendingInvite(null);
        return;
      }
      const pending = c as {
        outbound_invite?: {
          invitation_id: string;
          status: "active" | "pending_acceptance";
          expires_at: string;
          requester: PublicUser | null;
        } | null;
        my_request?: {
          invitation_id: string;
          status: "pending_acceptance";
          expires_at: string;
          creator: PublicUser | null;
        } | null;
      };
      const outbound = pending.outbound_invite;
      const mine = pending.my_request;
      if (outbound?.status === "pending_acceptance") {
        setInvitationId(outbound.invitation_id);
        setRequester(outbound.requester);
        setExpiresAt(outbound.expires_at);
        setUiState("PENDING_APPROVAL");
        return;
      }
      if (mine?.status === "pending_acceptance") {
        setInvitationId(mine.invitation_id);
        setPartnerName(labelOf(mine.creator));
        setExpiresAt(mine.expires_at);
        setUiState("WAITING_ON_PARTNER");
        return;
      }
      setUiState("NO_PARTNER");
    } catch {
      setUiState("NO_PARTNER");
    }
  }, []);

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
    void refresh();
  }, [router, refresh]);

  // Auto-create invite for new users (easier onboarding) when not redeeming.
  useEffect(() => {
    if (uiState !== "NO_PARTNER" || redeemToken.trim() || autoInviteTried.current) return;
    autoInviteTried.current = true;
    let cancelled = false;
    (async () => {
      setBusy(true);
      setError(null);
      try {
        const invite = await api.createInvite();
        if (cancelled) return;
        setInvitationId(invite.invitation_id);
        await applyInviteVisuals(invite.token, invite.invite_url, invite.expires_at);
        setUiState("INVITE_CREATED");
      } catch (err) {
        if (!cancelled) {
          setError(userFacingMessage(err, "Could not create invite"));
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uiState, redeemToken, applyInviteVisuals]);

  // Poll while waiting for approval either side.
  useEffect(() => {
    if (uiState !== "PENDING_APPROVAL" && uiState !== "WAITING_ON_PARTNER") return;
    const id = window.setInterval(() => void refresh(), 4000);
    return () => window.clearInterval(id);
  }, [uiState, refresh]);

  async function createInvite() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const invite = await api.createInvite();
      setInvitationId(invite.invitation_id);
      await applyInviteVisuals(invite.token, invite.invite_url, invite.expires_at);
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
      setInviteUrl(null);
      setInvitationId(null);
      setExpiresAt(null);
      setQrDataUrl(null);
      setRequester(null);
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
        try {
          const url = new URL(token);
          token = url.searchParams.get("token") || token;
        } catch {
          // plain token
        }
      }
      const pending = await api.redeemInvite(token);
      rememberPendingInvite(null);
      setInvitationId(pending.invitation_id);
      setPartnerName(labelOf(pending.creator));
      setExpiresAt(pending.expires_at);
      setUiState("WAITING_ON_PARTNER");
    } catch (err) {
      setError(userFacingMessage(err, "Could not send connection request"));
      setUiState("ERROR");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!invitationId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const connection = await api.acceptInvite(invitationId);
      setPartnerName(labelOf(connection.partner));
      setUiState("CONNECTED");
      router.push("/chat");
    } catch (err) {
      setError(userFacingMessage(err, "Could not approve request"));
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!invitationId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.rejectInvite(invitationId);
      setRequester(null);
      setInvitationId(null);
      setUiState("NO_PARTNER");
    } catch (err) {
      setError(userFacingMessage(err, "Could not reject request"));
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
    const value = inviteUrl || inviteToken;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Clipboard unavailable — copy the link manually.");
    }
  }

  if (uiState === "LOADING") {
    return (
      <AppShell>
      <main id="main" style={{ width: "100%", display: "grid", justifyItems: "center" }}>
        <p style={{ color: "var(--qp-ink-muted)" }}>Loading connection…</p>
      </main>
      </AppShell>
    );
  }

  return (
    <AppShell>
    <main id="main" style={{ width: "100%", display: "grid", justifyItems: "center" }}>
      <Panel title="Connect your partner">
        <p style={{ color: "var(--qp-ink-muted)", marginTop: 0 }}>
          Share your invite link. When they join, you approve the request to start chatting.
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

        {uiState === "PENDING_APPROVAL" ? (
          <div style={{ display: "grid", gap: "0.85rem", marginBottom: "1rem" }}>
            <p>
              <strong>{labelOf(requester)}</strong> wants to connect with you.
            </p>
            <Button disabled={busy} onClick={() => void approve()}>
              {busy ? "Working…" : "Accept connection"}
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void reject()}>
              Reject
            </Button>
          </div>
        ) : null}

        {uiState === "WAITING_ON_PARTNER" ? (
          <div style={{ display: "grid", gap: "0.75rem", marginBottom: "1rem" }}>
            <p>
              Request sent to <strong>{partnerName ?? "your partner"}</strong>. Waiting for them to
              accept.
            </p>
            <Button variant="ghost" disabled={busy} onClick={() => void refresh()}>
              Refresh status
            </Button>
          </div>
        ) : null}

        {uiState === "INVITE_CREATED" || uiState === "NO_PARTNER" || uiState === "ERROR" ? (
          <div style={{ display: "grid", gap: "1rem" }}>
            {uiState !== "INVITE_CREATED" ? (
              <Button onClick={() => void createInvite()} disabled={busy}>
                {busy ? "Working…" : "Create invite link"}
              </Button>
            ) : null}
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
                <div style={{ fontWeight: 600, marginBottom: "0.35rem" }}>Your invite link</div>
                <div>{inviteUrl || inviteToken}</div>
                {expiresAt ? (
                  <div style={{ color: "var(--qp-ink-muted)", marginTop: "0.5rem" }}>
                    Expires {new Date(expiresAt).toLocaleString()}
                  </div>
                ) : null}
                <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", flexWrap: "wrap" }}>
                  <Button type="button" variant="ghost" onClick={() => void copyInvite()}>
                    {copied ? "Copied" : "Copy invite link"}
                  </Button>
                  <Button type="button" variant="danger" disabled={busy} onClick={() => void cancelInvite()}>
                    Cancel invite
                  </Button>
                </div>
              </div>
            ) : null}
            <form onSubmit={redeem} style={{ display: "grid", gap: "0.75rem" }}>
              <TextField
                label="Have an invite?"
                placeholder="Paste invite link or token"
                value={redeemToken}
                onChange={(e) => setRedeemToken(e.target.value)}
              />
              <Button type="submit" variant="ghost" disabled={busy || !redeemToken.trim()}>
                Request to connect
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
    </AppShell>
  );
}

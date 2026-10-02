"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { decodePublicKey, encodePublicKey } from "@quepii/crypto";
import { Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { encodeBytes, getMessagingProtocol } from "@/lib/keystore";
import { encryptAndUploadMedia } from "@/lib/media";
import { getAccessToken } from "@/lib/session";
import { PrivacyShield } from "@/components/PrivacyShield";
import { SafeLinkCard } from "@/components/SafeLinkCard";
import { AsyncStateView, OfflineBanner } from "@/components/AsyncStateView";
import { enqueueEncrypted, requeueFailed, listOutbox } from "@/lib/offline-queue";
import { ensureOutboxLifecycle, onOutboxFlush, runOutboxFlush } from "@/lib/outbox-controller";
import {
  applyInboundWsMessage,
  syncLatestMessages,
  syncOlderMessages,
  type SyncedChatMessage,
} from "@/lib/chat-sync";
import { messageSendCopy, userFacingMessage } from "@/lib/user-facing-error";
import type { UiDelivery } from "@/lib/sync-state";
import {
  parseReactionPayload,
  parseStickerKey,
  reactionsForMessage,
  REACTION_EMOJIS,
} from "@/lib/reactions";

/**
 * Chat encrypts locally before send and decrypts locally on receive.
 * INV: if encryption fails → do not send plaintext.
 * Module 43: encrypt → persist ciphertext outbox → flush on lifecycle.
 * Module 44: sessions restored via IndexedDbSessionStore in keystore.
 * Module 45: syncLatest on open/reconnect; upsert by message_id.
 */
export default function ChatPage() {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [partnerDeviceId, setPartnerDeviceId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState("Partner");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<SyncedChatMessage[]>([]);
  const [ready, setReady] = useState(false);
  const [pageState, setPageState] = useState<"loading" | "ready" | "failed">("loading");
  const [stickerKeys, setStickerKeys] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [presence, setPresence] = useState<string>("offline");
  const [typing, setTyping] = useState(false);
  const [callId, setCallId] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<string | null>(null);
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [syncing, setSyncing] = useState(false);
  const [reactTarget, setReactTarget] = useState<string | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesRef = useRef<SyncedChatMessage[]>([]);
  messagesRef.current = messages;

  const refreshFromServer = useCallback(async (convId: string) => {
    setSyncing(true);
    try {
      const { messages: next } = await syncLatestMessages(convId, messagesRef.current);
      setMessages(next);
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't refresh messages."));
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const unsubLife = ensureOutboxLifecycle();
    const unsubFlush = onOutboxFlush((result) => {
      if (result.sent > 0) {
        setStatus(messageSendCopy({}));
        setMessages((prev) =>
          prev.map((m) =>
            m.delivery === "queued" || m.delivery === "sending" || m.delivery === "retrying"
              ? { ...m, delivery: "sent" as UiDelivery }
              : m,
          ),
        );
      }
      if (result.paused_auth) {
        setError(userFacingMessage(new Error("401 unauthorized")));
      }
    });
    const onOnline = () => {
      setOnline(true);
      setStatus(messageSendCopy({ offline: false, queued: true }));
    };
    const onOffline = () => {
      setOnline(false);
      setStatus(messageSendCopy({ offline: true }));
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      unsubLife();
      unsubFlush();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/auth");
      return;
    }
    (async () => {
      try {
        setPageState("loading");
        const connection = await api.getConnection();
        if (!("id" in connection) || !connection.id) {
          router.replace("/connect");
          return;
        }
        setConversationId(connection.conversation_id);
        setPartnerName(connection.partner.display_name ?? "Partner");

        const partnerDevices = await api.listPartnerDevices();
        const target = partnerDevices.devices[0];
        if (!target) {
          setError("Partner has no active devices yet.");
          setPageState("failed");
          return;
        }
        setPartnerDeviceId(target.id);

        try {
          const p = await api.getPartnerPresence();
          setPresence(p.state);
        } catch {
          setPresence("offline");
        }

        try {
          const packs = await api.listStickerPacks();
          if (packs.packs[0]) {
            const pack = await api.getStickerPack(packs.packs[0].pack_id);
            setStickerKeys(pack.stickers.map((s) => s.sticker_key));
          }
        } catch {
          // sticker catalog optional
        }

        const { messages: decrypted } = await syncLatestMessages(connection.conversation_id, []);
        // Overlay local outbox delivery states (ciphertext already queued)
        const pending = await listOutbox().catch(() => []);
        const withLocal = decrypted.map((m) => {
          const q = pending.find((p) => p.id === m.message_id);
          if (!q) return m;
          const delivery: UiDelivery =
            q.status === "FAILED"
              ? "failed"
              : q.status === "RETRY_WAIT" || q.status === "SENDING"
                ? "retrying"
                : "queued";
          return { ...m, delivery };
        });
        const localOnly = pending
          .filter((p) => !withLocal.some((m) => m.message_id === p.id))
          .map(
            (p): SyncedChatMessage => ({
              message_id: p.id,
              ciphertext: p.ciphertext,
              protocol_header: p.protocol_header,
              created_at: p.created_at,
              plaintext: undefined,
              delivery:
                p.status === "FAILED"
                  ? "failed"
                  : p.status === "RETRY_WAIT" || p.status === "SENDING"
                    ? "retrying"
                    : "queued",
            }),
          );
        setMessages(upsertLocal(withLocal, localOnly));
        setReady(true);
        setPageState("ready");
        void runOutboxFlush();
      } catch (err) {
        setError(userFacingMessage(err, "Failed to open chat"));
        setPageState("failed");
      }
    })();
  }, [router]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token || !ready || !conversationId) return;
    const base = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/^http/, "ws");
    let closed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    function connect() {
      if (closed) return;
      const ws = new WebSocket(`${base}/v1/ws`, ["quepii", `bearer.${token}`]);
      wsRef.current = ws;
      ws.onopen = () => {
        attempt = 0;
        ws.send(JSON.stringify({ type: "auth", payload: { access_token: token } }));
        // Reconnect order: authenticate → sync missed → flush outbox
        void refreshFromServer(conversationId!).then(() => runOutboxFlush());
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            payload?: Record<string, unknown>;
          };
          if (msg.type === "presence" && msg.payload?.state) setPresence(String(msg.payload.state));
          if (msg.type === "typing") setTyping(msg.payload?.state === "start");
          if (msg.type === "message.new" && msg.payload) {
            setMessages((prev) => applyInboundWsMessage(prev, msg.payload!));
            void refreshFromServer(conversationId!);
          }
          if (msg.type === "call.signal") {
            const action = String(msg.payload?.action ?? "");
            const id = String(msg.payload?.call_id ?? "");
            if (action === "incoming") {
              setCallId(id);
              setCallStatus(`Incoming ${String(msg.payload?.call_type ?? "audio")} call`);
            } else if (action === "end" || action === "reject") {
              setCallStatus(action);
              setCallId(null);
            }
          }
        } catch {
          /* ignore */
        }
      };
      ws.onclose = () => {
        wsRef.current = null;
        if (closed) return;
        attempt += 1;
        const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5));
        retryTimer = setTimeout(connect, delay);
      };
    }

    connect();
    const ping = setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: "ping" }));
    }, 25_000);
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      clearInterval(ping);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [ready, conversationId, refreshFromServer]);

  function emitTyping(active: boolean) {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify({ type: active ? "typing.start" : "typing.stop", payload: {} }));
  }

  async function startCall(call_type: "audio" | "video") {
    setError(null);
    try {
      const result = await api.createCall({
        call_type,
        callee_device_id: partnerDeviceId ?? undefined,
      });
      setCallId(result.call_id);
      setCallStatus(`${call_type} call ${result.status}`);
    } catch (err) {
      setError(userFacingMessage(err, "Call failed"));
    }
  }

  async function hangup() {
    if (!callId) return;
    try {
      await api.endCall(callId);
    } catch {
      /* ignore */
    }
    setCallId(null);
    setCallStatus("ended");
  }

  async function ensureOutboundSession(remoteDeviceId: string) {
    const protocol = await getMessagingProtocol();
    const bundle = await api.getPrekeyBundle(remoteDeviceId);
    await protocol.processPreKeyBundle({
      deviceId: bundle.device_id,
      identityKey: decodePublicKey(bundle.identity_key),
      identityAlgorithm: bundle.identity_algorithm,
      signedPreKey: {
        keyId: bundle.signed_pre_key.id,
        publicKey: decodePublicKey(bundle.signed_pre_key.public_key),
        signature: decodePublicKey(bundle.signed_pre_key.signature),
      },
      oneTimePreKey: bundle.one_time_pre_key
        ? {
            keyId: bundle.one_time_pre_key.id,
            publicKey: decodePublicKey(bundle.one_time_pre_key.public_key),
          }
        : undefined,
    });
    return protocol;
  }

  async function sendEncryptedPayload(
    plaintext: string,
    messageType: "text" | "sticker" | "media" | "voice_note" | "reaction" | "snap",
  ) {
    if (!conversationId || !partnerDeviceId || !ready) {
      throw new Error("Chat is not ready.");
    }
    let protocol = await getMessagingProtocol();
    let sealed;
    try {
      sealed = await protocol.encrypt(partnerDeviceId, new TextEncoder().encode(plaintext));
    } catch (err) {
      const missing =
        err instanceof Error && err.message.includes("SESSION_INVALID: no session");
      if (!missing) throw err;
      protocol = await ensureOutboundSession(partnerDeviceId);
      sealed = await protocol.encrypt(partnerDeviceId, new TextEncoder().encode(plaintext));
    }
    const messageId = crypto.randomUUID();
    const ciphertext = encodeBytes(sealed.ciphertext);
    const protocol_header = encodeBytes(sealed.protocolHeader);

    // Persist ciphertext first (Module 43) — never store plaintext
    await enqueueEncrypted({
      id: messageId,
      conversation_id: conversationId,
      recipient_device_id: partnerDeviceId,
      message_type: messageType,
      ciphertext,
      protocol_header,
      protocol_version: 1,
    });

    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    setMessages((prev) => [
      {
        message_id: messageId,
        ciphertext,
        protocol_header,
        created_at: new Date().toISOString(),
        plaintext,
        delivery: offline ? "queued" : "sending",
      },
      ...prev,
    ]);

    await runOutboxFlush();
    const still = await listOutbox();
    const row = still.find((x) => x.id === messageId);
    let delivery: UiDelivery = "sent";
    if (row) {
      if (row.status === "FAILED") delivery = "failed";
      else if (row.status === "RETRY_WAIT" || row.status === "SENDING") delivery = "retrying";
      else delivery = "queued";
    }
    setMessages((prev) =>
      prev.map((m) => (m.message_id === messageId ? { ...m, delivery } : m)),
    );
    setStatus(
      messageSendCopy({
        offline,
        queued: delivery === "queued",
        retrying: delivery === "retrying",
        failed: delivery === "failed",
      }),
    );
    return messageId;
  }

  async function retryFailed(messageId: string) {
    await requeueFailed(messageId);
    setMessages((prev) =>
      prev.map((m) => (m.message_id === messageId ? { ...m, delivery: "retrying" } : m)),
    );
    await runOutboxFlush();
  }

  async function loadOlder() {
    if (!conversationId) return;
    setSyncing(true);
    try {
      const { messages: next } = await syncOlderMessages(conversationId, messagesRef.current);
      setMessages(next);
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't load older messages."));
    } finally {
      setSyncing(false);
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setError(null);
    try {
      await sendEncryptedPayload(text, "text");
      setText("");
    } catch (err) {
      setError(userFacingMessage(err, "Send failed — message was not sent in plaintext"));
    }
  }

  async function sendSticker(key: string) {
    setError(null);
    try {
      await sendEncryptedPayload(JSON.stringify({ sticker_key: key }), "sticker");
      setStatus(`Sticker “${key}” sent (E2EE)`);
    } catch (err) {
      setError(userFacingMessage(err, "Sticker send failed"));
    }
  }

  async function sendReaction(targetMessageId: string, reaction: string, action: "add" | "remove" = "add") {
    setError(null);
    try {
      await sendEncryptedPayload(
        JSON.stringify({
          reaction,
          target_message_id: targetMessageId,
          action,
        }),
        "reaction",
      );
      setReactTarget(null);
      setStatus(action === "add" ? "Reaction sent" : "Reaction removed");
    } catch (err) {
      setError(userFacingMessage(err, "Reaction failed"));
    }
  }

  function displayBody(m: SyncedChatMessage): string | null {
    if (!m.plaintext) return null;
    if (m.message_type === "reaction" || parseReactionPayload(m.plaintext)) return null;
    const sticker = parseStickerKey(m.plaintext);
    if (sticker || m.message_type === "sticker") {
      return sticker ? `Sticker: ${sticker}` : m.plaintext;
    }
    return m.plaintext;
  }

  const visibleMessages = messages.filter((m) => {
    if (m.message_type === "reaction") return false;
    if (m.plaintext && parseReactionPayload(m.plaintext)) return false;
    return true;
  });

  async function onPickFile(file: File | null, asSnap = false) {
    if (!file || !conversationId || !partnerDeviceId) return;
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const kind = asSnap ? "snap" : file.type.startsWith("image/") ? "image" : "file";
      const uploaded = await encryptAndUploadMedia(bytes, kind, file.type || undefined);
      const envelope = JSON.stringify({
        media_id: uploaded.mediaId,
        media_key: encodePublicKey(uploaded.mediaKey),
        nonce: encodePublicKey(uploaded.nonce),
        name_hint: file.name.slice(0, 64),
      });
      const messageId = await sendEncryptedPayload(envelope, asSnap ? "snap" : "media");
      await api.linkMessageMedia(messageId, uploaded.mediaId);
      if (asSnap) {
        await api.createSnap({
          message_id: messageId,
          media_id: uploaded.mediaId,
          conversation_id: conversationId,
          view_once: true,
        });
        setStatus("Encrypted snap uploaded");
      } else {
        setStatus("Encrypted media uploaded");
      }
    } catch (err) {
      setError(userFacingMessage(err, "Media send failed"));
    }
  }

  async function toggleVoiceNote() {
    if (recording) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => chunks.push(ev.data);
      setRecording(true);
      recorder.start();
      await new Promise((r) => setTimeout(r, 2500));
      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const uploaded = await encryptAndUploadMedia(bytes, "voice_note", blob.type, 3);
      const envelope = JSON.stringify({
        media_id: uploaded.mediaId,
        media_key: encodePublicKey(uploaded.mediaKey),
        nonce: encodePublicKey(uploaded.nonce),
      });
      const messageId = await sendEncryptedPayload(envelope, "voice_note");
      await api.linkMessageMedia(messageId, uploaded.mediaId);
      setStatus("Encrypted voice note sent");
    } catch (err) {
      setRecording(false);
      setError(userFacingMessage(err, "Voice note failed"));
    }
  }

  function deliveryLabel(d?: UiDelivery): string {
    switch (d) {
      case "sending":
        return "Sending";
      case "queued":
        return "Offline · queued";
      case "retrying":
        return "Retrying";
      case "failed":
        return "Failed";
      case "sent":
        return "Sent";
      case "delivered":
        return "Delivered";
      case "read":
        return "Read";
      default:
        return "";
    }
  }

  return (
    <PrivacyShield>
      <main
        id="main"
        style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}
      >
        <Panel title={`Chat with ${partnerName}`}>
          <p style={{ color: "var(--qp-ink-muted)", marginTop: 0 }}>
            Messages are encrypted on this device before upload. The server only sees ciphertext.
          </p>
          <OfflineBanner online={online} />
          {pageState === "loading" ? <AsyncStateView state="loading" /> : null}
          {pageState === "failed" ? (
            <AsyncStateView
              state="failed"
              description={error ?? undefined}
              onRetry={() => window.location.reload()}
            />
          ) : null}
          {syncing ? <AsyncStateView state="loading" title="Syncing" description="Updating conversation…" /> : null}
          <p aria-live="polite" style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
            Presence: {presence}
            {typing ? " · partner is typing" : ""}
            {callStatus ? ` · ${callStatus}` : ""}
          </p>
          <div
            role="log"
            aria-label="Message history"
            aria-relevant="additions"
            style={{
              margin: "1rem 0",
              maxHeight: 280,
              overflow: "auto",
              display: "grid",
              gap: "0.5rem",
            }}
          >
            {ready && visibleMessages.length === 0 ? (
              <AsyncStateView
                state="empty"
                title="No messages yet"
                description="Say hello — messages are end-to-end encrypted."
              />
            ) : (
              visibleMessages.map((m) => {
                const body = displayBody(m);
                const reacts = reactionsForMessage(messages, m.message_id);
                return (
                  <article
                    key={m.message_id}
                    aria-label={`Message at ${m.created_at}`}
                    style={{
                      padding: "0.65rem 0.8rem",
                      borderRadius: 12,
                      background: "rgba(0,0,0,0.22)",
                      fontSize: "0.85rem",
                      wordBreak: "break-word",
                    }}
                  >
                    <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.75rem" }}>
                      <time dateTime={m.created_at}>{m.created_at}</time>
                      {m.delivery ? ` · ${deliveryLabel(m.delivery)}` : ""}
                    </div>
                    {body ? (
                      <SafeLinkCard text={body} />
                    ) : m.decrypt_error ? (
                      <div style={{ color: "var(--qp-danger)" }} role="alert">
                        Unable to decrypt securely
                      </div>
                    ) : m.delivery === "queued" ||
                      m.delivery === "sending" ||
                      m.delivery === "retrying" ? (
                      <div style={{ color: "var(--qp-ink-muted)" }}>Encrypted message queued…</div>
                    ) : (
                      <div style={{ color: "var(--qp-ink-muted)" }}>Encrypted message</div>
                    )}
                    {reacts.size > 0 ? (
                      <div style={{ marginTop: "0.35rem", display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                        {[...reacts.entries()].map(([emoji, count]) => (
                          <span
                            key={emoji}
                            style={{
                              background: "rgba(255,255,255,0.08)",
                              borderRadius: 999,
                              padding: "0.15rem 0.45rem",
                              fontSize: "0.8rem",
                            }}
                          >
                            {emoji}
                            {count > 1 ? ` ${count}` : ""}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <div style={{ marginTop: "0.35rem", display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setReactTarget(reactTarget === m.message_id ? null : m.message_id)}
                        aria-label="Add reaction"
                      >
                        React
                      </Button>
                      {m.delivery === "failed" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => void retryFailed(m.message_id)}
                          aria-label="Retry sending message"
                        >
                          Try again
                        </Button>
                      ) : null}
                    </div>
                    {reactTarget === m.message_id ? (
                      <div
                        role="group"
                        aria-label="Choose reaction"
                        style={{ display: "flex", gap: "0.35rem", marginTop: "0.4rem", flexWrap: "wrap" }}
                      >
                        {REACTION_EMOJIS.map((emoji) => (
                          <Button
                            key={emoji}
                            type="button"
                            variant="ghost"
                            onClick={() => void sendReaction(m.message_id, emoji, "add")}
                            aria-label={`React with ${emoji}`}
                          >
                            {emoji}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
          {ready ? (
            <Button type="button" variant="ghost" onClick={() => void loadOlder()} disabled={syncing}>
              Load older messages
            </Button>
          ) : null}
          <form onSubmit={send} style={{ display: "grid", gap: "0.75rem" }} aria-label="Compose message">
            <TextField
              label="Message"
              placeholder="Write something private"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                emitTyping(true);
                if (typingTimer.current) clearTimeout(typingTimer.current);
                typingTimer.current = setTimeout(() => emitTyping(false), 1500);
              }}
            />
            <Button type="submit" disabled={!ready}>
              Encrypt & send
            </Button>
          </form>
          {stickerKeys.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginTop: "0.75rem" }}>
              {stickerKeys.map((key) => (
                <Button key={key} variant="ghost" type="button" onClick={() => sendSticker(key)}>
                  {key}
                </Button>
              ))}
            </div>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.75rem" }}>
            <label style={{ cursor: "pointer" }}>
              <span
                style={{
                  display: "inline-block",
                  padding: "0.45rem 0.8rem",
                  borderRadius: 10,
                  background: "rgba(0,0,0,0.22)",
                  fontSize: "0.85rem",
                }}
              >
                Attach file
              </span>
              <input
                type="file"
                hidden
                onChange={(e) => onPickFile(e.target.files?.[0] ?? null, false)}
              />
            </label>
            <label style={{ cursor: "pointer" }}>
              <span
                style={{
                  display: "inline-block",
                  padding: "0.45rem 0.8rem",
                  borderRadius: 10,
                  background: "rgba(0,0,0,0.22)",
                  fontSize: "0.85rem",
                }}
              >
                Snap
              </span>
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => onPickFile(e.target.files?.[0] ?? null, true)}
              />
            </label>
            <Button type="button" variant="ghost" disabled={recording || !ready} onClick={toggleVoiceNote}>
              {recording ? "Recording…" : "Voice note (2.5s)"}
            </Button>
          </div>
          {status ? (
            <p style={{ color: "var(--qp-accent)" }} aria-live="polite">
              {status}
            </p>
          ) : null}
          {error ? (
            <p style={{ color: "var(--qp-danger)" }} role="alert">
              {error}
            </p>
          ) : null}
          <div style={{ marginTop: "1rem", display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <Button variant="ghost" type="button" disabled={!ready} onClick={() => startCall("audio")}>
              Audio call
            </Button>
            <Button variant="ghost" type="button" disabled={!ready} onClick={() => startCall("video")}>
              Video call
            </Button>
            {callId ? (
              <Button variant="danger" type="button" onClick={hangup}>
                End call
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => router.push("/settings")}>
              Settings
            </Button>
            <Button variant="ghost" onClick={() => router.push("/devices")}>
              Devices
            </Button>
          </div>
        </Panel>
      </main>
    </PrivacyShield>
  );
}

function upsertLocal(a: SyncedChatMessage[], b: SyncedChatMessage[]): SyncedChatMessage[] {
  const map = new Map<string, SyncedChatMessage>();
  for (const m of a) map.set(m.message_id, m);
  for (const m of b) {
    const prev = map.get(m.message_id);
    map.set(m.message_id, prev ? { ...prev, ...m, plaintext: prev.plaintext ?? m.plaintext } : m);
  }
  return [...map.values()].sort((x, y) => y.created_at.localeCompare(x.created_at));
}

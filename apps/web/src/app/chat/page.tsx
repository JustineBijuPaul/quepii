"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { decodePublicKey } from "@quepii/crypto";
import { Button, Panel, TextField } from "@quepii/ui";
import { encodePublicKey } from "@quepii/crypto";
import { api } from "@/lib/api";
import { decodeBytes, encodeBytes, getMessagingProtocol } from "@/lib/keystore";
import { encryptAndUploadMedia } from "@/lib/media";
import { getAccessToken } from "@/lib/session";
import { PrivacyShield } from "@/components/PrivacyShield";
import { SafeLinkCard } from "@/components/SafeLinkCard";
import { enqueueEncrypted, flushOutbox } from "@/lib/offline-queue";

interface ChatMessage {
  message_id: string;
  ciphertext: string;
  protocol_header?: string;
  sender_device_id?: string;
  created_at: string;
  plaintext?: string;
  decrypt_error?: string;
}

/**
 * Chat encrypts locally before send and decrypts locally on receive.
 * INV: if encryption fails → do not send plaintext.
 * Session establishment is lazy on send; inbound prekey messages establish on decrypt.
 */
export default function ChatPage() {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [partnerDeviceId, setPartnerDeviceId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState("Partner");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [ready, setReady] = useState(false);
  const [stickerKeys, setStickerKeys] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [presence, setPresence] = useState<string>("offline");
  const [typing, setTyping] = useState(false);
  const [callId, setCallId] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<string | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/auth");
      return;
    }
    (async () => {
      try {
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
          return;
        }
        setPartnerDeviceId(target.id);
        setReady(true);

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
          // sticker catalog optional for chat render
        }

        const protocol = await getMessagingProtocol();
        const sync = await api.syncMessages(connection.conversation_id);
        const decrypted: ChatMessage[] = [];
        for (const m of sync.messages ?? []) {
          const row: ChatMessage = {
            message_id: m.message_id,
            ciphertext: m.ciphertext,
            protocol_header: m.protocol_header,
            sender_device_id: m.sender_device_id,
            created_at: m.created_at,
          };
          if (m.protocol_header && m.sender_device_id) {
            try {
              const plain = await protocol.decrypt(
                m.sender_device_id,
                decodeBytes(m.ciphertext),
                decodeBytes(m.protocol_header),
              );
              row.plaintext = new TextDecoder().decode(plain);
            } catch {
              row.decrypt_error = "CRYPTO_VERIFICATION_FAILED";
            }
          }
          decrypted.push(row);
        }
        setMessages(decrypted);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to open chat");
      }
    })();
  }, [router]);


  useEffect(() => {
    const token = getAccessToken();
    if (!token || !ready) return;
    const base = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/^http/, "ws");
    // Prefer Sec-WebSocket-Protocol bearer token — avoid access_token in query/logs/Referer.
    const ws = new WebSocket(`${base}/v1/ws`, ["quepii", `bearer.${token}`]);
    wsRef.current = ws;
    ws.onopen = () => {
      // Fallback first-message auth if server ignored subprotocol
      ws.send(JSON.stringify({ type: "auth", payload: { access_token: token } }));
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { type?: string; payload?: Record<string, unknown> };
        if (msg.type === "presence" && msg.payload?.state) setPresence(String(msg.payload.state));
        if (msg.type === "typing") setTyping(msg.payload?.state === "start");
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
    const ping = setInterval(() => {
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: "ping" }));
    }, 25_000);
    return () => {
      clearInterval(ping);
      ws.close();
      wsRef.current = null;
    };
  }, [ready]);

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
      setError(err instanceof Error ? err.message : "Call failed");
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
    const envelope = {
      conversation_id: conversationId,
      message_id: messageId,
      recipient_device_id: partnerDeviceId,
      message_type: messageType,
      ciphertext,
      protocol_header,
      protocol_version: 1,
      idempotency_key: messageId,
    };
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        throw new Error("offline");
      }
      await api.sendMessage(envelope);
    } catch {
      await enqueueEncrypted({
        id: messageId,
        conversation_id: conversationId,
        recipient_device_id: partnerDeviceId,
        message_type: messageType,
        ciphertext,
        protocol_header,
        protocol_version: 1,
      });
      setStatus("Queued encrypted message offline — will send when online");
    }
    setMessages((prev) => [
      {
        message_id: messageId,
        ciphertext,
        protocol_header,
        created_at: new Date().toISOString(),
        plaintext,
      },
      ...prev,
    ]);
    return messageId;
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setError(null);
    try {
      await sendEncryptedPayload(text, "text");
      setStatus("Encrypted message accepted by server");
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed — message was not sent in plaintext");
    }
  }

  async function sendSticker(key: string) {
    setError(null);
    try {
      await sendEncryptedPayload(JSON.stringify({ sticker_key: key }), "sticker");
      setStatus(`Sticker “${key}” sent (E2EE)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sticker send failed");
    }
  }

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
      setError(err instanceof Error ? err.message : "Media send failed");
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
      setError(err instanceof Error ? err.message : "Voice note failed");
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
        <p
          aria-live="polite"
          style={{ color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}
        >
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
          {messages.length === 0 ? (
            <p style={{ color: "var(--qp-ink-muted)" }}>No messages yet.</p>
          ) : (
            messages.map((m) => (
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
                </div>
                {m.plaintext ? (
                  <SafeLinkCard text={m.plaintext} />
                ) : m.decrypt_error ? (
                  <div style={{ color: "var(--qp-danger)" }} role="alert">
                    Unable to decrypt securely
                  </div>
                ) : (
                  <div style={{ color: "var(--qp-ink-muted)" }}>
                    Encrypted message (ciphertext preview): {m.ciphertext.slice(0, 48)}…
                  </div>
                )}
              </article>
            ))
          )}
        </div>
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
        {status ? <p style={{ color: "var(--qp-accent)" }}>{status}</p> : null}
        {error ? <p style={{ color: "var(--qp-danger)" }}>{error}</p> : null}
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

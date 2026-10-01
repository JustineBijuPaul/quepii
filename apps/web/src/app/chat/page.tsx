"use client";

import { type FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { randomBytes, sealPayload } from "@quepii/crypto";
import { Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/session";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Chat UI encrypts locally before send.
 * INV: if encryption fails → do not send plaintext.
 * Session message key here is interim scaffolding until libsignal sessions are wired.
 */
export default function ChatPage() {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [partnerDeviceId, setPartnerDeviceId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState("Partner");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{ message_id: string; ciphertext: string; created_at: string }>
  >([]);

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
        // Partner device discovery: for MVP, caller must know device via /devices of partner
        // through prekey fetch after connection — placeholder until device directory endpoint.
        setPartnerDeviceId(null);
        const sync = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/v1/conversations/${connection.conversation_id}/messages`,
          { headers: { Authorization: `Bearer ${getAccessToken()}` } },
        ).then((r) => r.json());
        setMessages(sync.messages ?? []);
      } catch {
        router.replace("/auth");
      }
    })();
  }, [router]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!conversationId || !partnerDeviceId || !text.trim()) {
      setError("Partner device not selected yet. Paste recipient device id below for this milestone.");
      return;
    }
    setError(null);
    try {
      const key = randomBytes(32);
      const sealed = sealPayload(new TextEncoder().encode(text), key);
      const messageId = crypto.randomUUID();
      const ciphertext = toBase64Url(sealed.ciphertext);
      await api.sendMessage({
        conversation_id: conversationId,
        message_id: messageId,
        recipient_device_id: partnerDeviceId,
        message_type: "text",
        ciphertext,
        protocol_header: toBase64Url(sealed.nonce),
        idempotency_key: messageId,
      });
      // Media/message keys stay local — never uploaded beside ciphertext.
      setStatus("Encrypted message accepted by server");
      setText("");
      setMessages((prev) => [
        {
          message_id: messageId,
          ciphertext,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed — message was not sent in plaintext");
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
      <Panel title={`Chat with ${partnerName}`}>
        <p style={{ color: "var(--qp-ink-muted)", marginTop: 0 }}>
          Messages are encrypted on this device before upload. The server only sees ciphertext.
        </p>
        <TextField
          placeholder="Recipient device id (temporary until device directory UI)"
          value={partnerDeviceId ?? ""}
          onChange={(e) => setPartnerDeviceId(e.target.value)}
        />
        <div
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
              <div
                key={m.message_id}
                style={{
                  padding: "0.65rem 0.8rem",
                  borderRadius: 12,
                  background: "rgba(0,0,0,0.22)",
                  fontSize: "0.8rem",
                  wordBreak: "break-all",
                }}
              >
                <div style={{ color: "var(--qp-ink-muted)" }}>{m.created_at}</div>
                <div>ciphertext: {m.ciphertext.slice(0, 48)}…</div>
              </div>
            ))
          )}
        </div>
        <form onSubmit={send} style={{ display: "grid", gap: "0.75rem" }}>
          <TextField
            placeholder="Write something private"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button type="submit">Encrypt & send</Button>
        </form>
        {status ? <p style={{ color: "var(--qp-accent)" }}>{status}</p> : null}
        {error ? <p style={{ color: "var(--qp-danger)" }}>{error}</p> : null}
        <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
          <Button variant="ghost" onClick={() => router.push("/settings")}>
            Settings
          </Button>
          <Button variant="ghost" onClick={() => router.push("/devices")}>
            Devices
          </Button>
        </div>
      </Panel>
    </main>
  );
}

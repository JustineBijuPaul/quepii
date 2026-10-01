"use client";

import { type FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { decodePublicKey } from "@quepii/crypto";
import { Button, Panel, TextField } from "@quepii/ui";
import { api } from "@/lib/api";
import { decodeBytes, encodeBytes, getMessagingProtocol } from "@/lib/keystore";
import { getAccessToken } from "@/lib/session";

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

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!conversationId || !partnerDeviceId || !text.trim() || !ready) {
      setError("Chat is not ready.");
      return;
    }
    setError(null);
    try {
      let protocol = await getMessagingProtocol();
      let sealed;
      try {
        sealed = await protocol.encrypt(partnerDeviceId, new TextEncoder().encode(text));
      } catch (err) {
        const missing =
          err instanceof Error && err.message.includes("SESSION_INVALID: no session");
        if (!missing) throw err;
        protocol = await ensureOutboundSession(partnerDeviceId);
        sealed = await protocol.encrypt(partnerDeviceId, new TextEncoder().encode(text));
      }
      const messageId = crypto.randomUUID();
      const ciphertext = encodeBytes(sealed.ciphertext);
      const protocol_header = encodeBytes(sealed.protocolHeader);
      await api.sendMessage({
        conversation_id: conversationId,
        message_id: messageId,
        recipient_device_id: partnerDeviceId,
        message_type: "text",
        ciphertext,
        protocol_header,
        idempotency_key: messageId,
      });
      setStatus("Encrypted message accepted by server");
      setMessages((prev) => [
        {
          message_id: messageId,
          ciphertext,
          protocol_header,
          created_at: new Date().toISOString(),
          plaintext: text,
        },
        ...prev,
      ]);
      setText("");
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
                  fontSize: "0.85rem",
                  wordBreak: "break-word",
                }}
              >
                <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.75rem" }}>
                  {m.created_at}
                </div>
                {m.plaintext ? (
                  <div>{m.plaintext}</div>
                ) : m.decrypt_error ? (
                  <div style={{ color: "var(--qp-danger)" }}>Unable to decrypt securely</div>
                ) : (
                  <div style={{ color: "var(--qp-ink-muted)" }}>
                    ciphertext: {m.ciphertext.slice(0, 48)}…
                  </div>
                )}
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
          <Button type="submit" disabled={!ready}>
            Encrypt & send
          </Button>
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

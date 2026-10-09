"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { decodePublicKey, encodePublicKey, encryptMedia } from "@quepii/crypto";
import { Button } from "@quepii/ui";
import { api } from "@/lib/api";
import { encodeBytes, getLocalDeviceId, getMessagingProtocol } from "@/lib/keystore";
import { saveMessagePlaintext, sealLegacyPlaintext } from "@/lib/message-plaintext";
import { encryptAndUploadMedia } from "@/lib/media";
import { getAccessToken } from "@/lib/session";
import { PrivacyShield } from "@/components/PrivacyShield";
import { AppShell } from "@/components/AppShell";
import { notifyIfBackground } from "@/lib/browser-notify";
import { SafeLinkCard } from "@/components/SafeLinkCard";
import { AsyncStateView, OfflineBanner } from "@/components/AsyncStateView";
import { MediaViewer } from "@/components/MediaViewer";
import { SnapViewer } from "@/components/SnapViewer";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { parseVoiceNote, VoiceNotePlayer } from "@/components/VoiceNotePlayer";
import { CallOverlay } from "@/components/CallOverlay";
import { enqueueEncrypted, listOutbox, putCipherBlob, requeueFailed } from "@/lib/offline-queue";
import { mediaValidationMessage, validateMediaBytes, VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS, VOICE_MAX_SECONDS } from "@/lib/media-validate";
import { localVideoUrl, rememberLocalVideo } from "@/lib/video-preview";
import { localPhotoUrl, preparePhotoFile, rememberLocalPhoto } from "@/lib/photo";
import { ensureOutboxLifecycle, onOutboxFlush, runOutboxFlush } from "@/lib/outbox-controller";
import {
  applyInboundWsMessage,
  syncLatestMessages,
  syncOlderMessages,
  type SyncedChatMessage,
} from "@/lib/chat-sync";
import { messageSendCopy, userFacingMessage } from "@/lib/user-facing-error";
import { applyReceipt, type UiDelivery } from "@/lib/sync-state";
import {
  parseReactionPayload,
  parseStickerKey,
  reactionsForMessage,
  REACTION_EMOJIS,
} from "@/lib/reactions";
import { createCallController } from "@/lib/webrtc-call";
import { wsReconnectDelayMs } from "@/lib/ws-lifecycle";
import { copy } from "@quepii/tokens";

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
  const [myDeviceId, setMyDeviceId] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<SyncedChatMessage[]>([]);
  const [ready, setReady] = useState(false);
  const [pageState, setPageState] = useState<"loading" | "ready" | "failed">("loading");
  const [stickerKeys, setStickerKeys] = useState<string[]>([]);
  const [presence, setPresence] = useState<string>("offline");
  const [typing, setTyping] = useState(false);
  const [wsLabel, setWsLabel] = useState("Connecting…");
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [reactTarget, setReactTarget] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [photoDraft, setPhotoDraft] = useState<{ file: File; url: string; asSnap: boolean } | null>(null);
  const [videoDraft, setVideoDraft] = useState<{
    file: File;
    url: string;
    duration: number;
    asSnap: boolean;
  } | null>(null);
  const [viewer, setViewer] = useState<{
    mediaId: string;
    mediaKey: string;
    nonce: string;
    mime?: string;
  } | null>(null);
  const [snapView, setSnapView] = useState<{
    snapId: string;
    mediaKey: string;
    nonce: string;
    mime?: string;
  } | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const callRef = useRef(createCallController());
  const messagesRef = useRef<SyncedChatMessage[]>([]);
  messagesRef.current = messages;
  const logRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const scrollAnchorRef = useRef<{ height: number; top: number } | null>(null);
  const [unseenBelow, setUnseenBelow] = useState(false);

  useEffect(() => {
    const c = callRef.current;
    return () => c.dispose();
  }, []);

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
      if (result.sent_ids.length > 0) {
        const sent = new Set(result.sent_ids);
        setStatus(messageSendCopy({}));
        setMessages((prev) =>
          prev.map((m) =>
            sent.has(m.message_id) &&
            (m.delivery === "queued" || m.delivery === "sending" || m.delivery === "retrying")
              ? { ...m, delivery: "sent" as UiDelivery }
              : m,
          ),
        );
      }
      if (result.paused_auth) {
        setError(userFacingMessage(new Error("401 unauthorized")));
      }
    });
    setOnline(navigator.onLine);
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
        void sealLegacyPlaintext().catch(() => undefined);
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
        setMyDeviceId(await getLocalDeviceId().catch(() => null));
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
    if (!ready || !conversationId) return;
    const base = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/^http/, "ws");
    let closed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    function connect() {
      const liveToken = getAccessToken();
      if (!liveToken || closed) return;
      setWsLabel(attempt > 0 ? "Reconnecting…" : "Connecting…");
      const ws = new WebSocket(`${base}/v1/ws`, ["quepii", `bearer.${liveToken}`]);
      wsRef.current = ws;
      ws.onopen = () => {
        attempt = 0;
        setWsLabel("Connected");
        ws.send(JSON.stringify({ type: "auth", payload: { access_token: getAccessToken() } }));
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
          if (
            (msg.type === "message.delivered" || msg.type === "message.read") &&
            msg.payload?.message_id
          ) {
            const status = msg.type === "message.read" ? "read" : "delivered";
            setMessages((prev) => applyReceipt(prev, String(msg.payload!.message_id), status));
          }
          if (msg.type === "message.new" && msg.payload) {
            notifyIfBackground("New message");
            setMessages((prev) => applyInboundWsMessage(prev, msg.payload!));
            // Debounced sync for decryption — avoid full pull on every event (Module 89)
            if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
            syncDebounceRef.current = setTimeout(() => {
              void refreshFromServer(conversationId!);
            }, 400);
          }
          if (msg.type === "call.signal" && msg.payload) {
            if (msg.payload.action === "incoming") notifyIfBackground("Incoming call");
            void callRef.current.handleSignal(msg.payload);
          }
        } catch {
          /* ignore */
        }
      };
      ws.onclose = () => {
        wsRef.current = null;
        if (closed) return;
        attempt += 1;
        setWsLabel("Connection lost. Reconnecting…");
        const delay = wsReconnectDelayMs(attempt);
        retryTimer = setTimeout(connect, delay);
      };
    }

    connect();
    const onRefreshed = () => {
      const ws = wsRef.current;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
        return;
      }
      connect();
    };
    window.addEventListener("quepii-auth-refreshed", onRefreshed);
    const ping = setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: "ping" }));
    }, 25_000);
    return () => {
      closed = true;
      window.removeEventListener("quepii-auth-refreshed", onRefreshed);
      if (retryTimer) clearTimeout(retryTimer);
      if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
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
      await callRef.current.startOutgoing(call_type, partnerDeviceId);
    } catch (err) {
      setError(userFacingMessage(err, "Call failed"));
    }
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
    await saveMessagePlaintext(messageId, plaintext).catch(() => undefined);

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
    stickToBottomRef.current = true;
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

  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const anchor = scrollAnchorRef.current;
    if (anchor) {
      el.scrollTop = anchor.top + (el.scrollHeight - anchor.height);
      scrollAnchorRef.current = null;
      return;
    }
    if (stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setUnseenBelow(false);
      return;
    }
    setUnseenBelow(true);
  }, [messages]);

  async function loadOlder() {
    if (!conversationId) return;
    const el = logRef.current;
    if (el) {
      scrollAnchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
      stickToBottomRef.current = false;
    }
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
    try {
      const parsed = JSON.parse(m.plaintext) as { media_id?: string; mime?: string };
      if (parsed.media_id) {
        if (m.message_type === "voice_note") return "Voice note";
        if (m.message_type === "snap") return "Snap";
        if (parsed.mime?.startsWith("image/")) return "Photo";
        if (parsed.mime?.startsWith("video/")) return "Video";
        if (parsed.mime?.startsWith("audio/")) return "Audio";
        return "Attachment";
      }
    } catch {
      /* plain text */
    }
    return m.plaintext;
  }

  const filteredMessages = messages.filter((m) => {
    if (m.message_type === "reaction") return false;
    if (m.plaintext && parseReactionPayload(m.plaintext)) return false;
    return true;
  });
  /** Module 89 — window DOM nodes; older history via pagination, not full mount. */
  const RENDER_WINDOW = 120;
  const visibleMessages = [...filteredMessages.slice(0, RENDER_WINDOW)].reverse();

  function stageFile(file: File | null, asSnap = false) {
    if (!file) return;
    if (file.type.startsWith("video/")) {
      if (file.size > VIDEO_MAX_BYTES) {
        setError(mediaValidationMessage("video_too_large"));
        return;
      }
      const url = URL.createObjectURL(file);
      setVideoDraft((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { file, url, duration: 0, asSnap };
      });
      setError(null);
      return;
    }
    const image = file.type.startsWith("image/") || asSnap;
    if (image) {
      const url = URL.createObjectURL(file);
      setPhotoDraft((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { file, url, asSnap };
      });
      setError(null);
      return;
    }
    void onPickFile(file, asSnap);
  }

  async function sendVideoDraft() {
    if (!videoDraft || !conversationId || !partnerDeviceId) return;
    const draft = videoDraft;
    if (draft.duration > VIDEO_MAX_SECONDS) {
      setError(mediaValidationMessage("video_too_long"));
      return;
    }
    setError(null);
    try {
      const bytes = new Uint8Array(await draft.file.arrayBuffer());
      const mime = (draft.file.type || "video/mp4").split(";")[0] || "video/mp4";
      const validated = validateMediaBytes(bytes, mime);
      if (!validated.ok) throw new Error(mediaValidationMessage(validated.reason));
      const sealed = encryptMedia(bytes);
      const messageId = crypto.randomUUID();
      await putCipherBlob(messageId, sealed.ciphertext);
      const duration = Math.max(1, Math.round(draft.duration || 1));
      const preview = JSON.stringify({
        mime: validated.mediaType,
        duration_seconds: duration,
        ...(draft.asSnap ? { view_once: true } : {}),
      });
      rememberLocalVideo(messageId, draft.url);
      setVideoDraft(null);
      await saveMessagePlaintext(messageId, preview).catch(() => undefined);
      await enqueueEncrypted({
        id: messageId,
        conversation_id: conversationId,
        recipient_device_id: partnerDeviceId,
        message_type: draft.asSnap ? "snap" : "media",
        ciphertext: "",
        protocol_version: 1,
        pending_media: {
          kind: draft.asSnap ? "snap" : "video",
          ciphertext_b64: "",
          blob_id: messageId,
          media_key: encodePublicKey(sealed.mediaKey),
          nonce: encodePublicKey(sealed.nonce),
          ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
          mime: validated.mediaType,
          duration_seconds: duration,
        },
      });
      stickToBottomRef.current = true;
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setMessages((prev) => [
        {
          message_id: messageId,
          ciphertext: "",
          created_at: new Date().toISOString(),
          plaintext: preview,
          message_type: draft.asSnap ? "snap" : "media",
          delivery: offline ? "queued" : "sending",
        },
        ...prev,
      ]);
      void runOutboxFlush().then(async () => {
        const still = await listOutbox();
        const row = still.find((x) => x.id === messageId);
        let delivery: UiDelivery = "sent";
        if (row) {
          if (row.status === "FAILED") delivery = "failed";
          else if (row.status === "RETRY_WAIT" || row.status === "SENDING") delivery = "retrying";
          else delivery = "queued";
        }
        setMessages((prev) => prev.map((m) => (m.message_id === messageId ? { ...m, delivery } : m)));
      });
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't send video."));
    }
  }

  async function sendPhotoDraft() {
    if (!photoDraft || !conversationId || !partnerDeviceId) return;
    const draft = photoDraft;
    setError(null);
    try {
      const prepared = await preparePhotoFile(draft.file);
      const validated = validateMediaBytes(prepared.bytes, prepared.mime);
      if (!validated.ok) throw new Error(mediaValidationMessage(validated.reason));
      const sealed = encryptMedia(prepared.bytes);
      const messageId = crypto.randomUUID();
      const kind = draft.asSnap ? "snap" : "image";
      const preview = JSON.stringify({
        mime: validated.mediaType,
        ...(draft.asSnap ? { view_once: true } : {}),
      });
      rememberLocalPhoto(messageId, draft.url);
      setPhotoDraft(null);
      await saveMessagePlaintext(messageId, preview).catch(() => undefined);
      await enqueueEncrypted({
        id: messageId,
        conversation_id: conversationId,
        recipient_device_id: partnerDeviceId,
        message_type: draft.asSnap ? "snap" : "media",
        ciphertext: "",
        protocol_version: 1,
        pending_media: {
          kind,
          ciphertext_b64: encodePublicKey(sealed.ciphertext),
          media_key: encodePublicKey(sealed.mediaKey),
          nonce: encodePublicKey(sealed.nonce),
          ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
          mime: validated.mediaType,
        },
      });
      stickToBottomRef.current = true;
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setMessages((prev) => [
        {
          message_id: messageId,
          ciphertext: "",
          created_at: new Date().toISOString(),
          plaintext: preview,
          message_type: draft.asSnap ? "snap" : "media",
          delivery: offline ? "queued" : "sending",
        },
        ...prev,
      ]);
      void runOutboxFlush().then(async () => {
        const still = await listOutbox();
        const row = still.find((x) => x.id === messageId);
        let delivery: UiDelivery = "sent";
        if (row) {
          if (row.status === "FAILED") delivery = "failed";
          else if (row.status === "RETRY_WAIT" || row.status === "SENDING") delivery = "retrying";
          else delivery = "queued";
        }
        setMessages((prev) => prev.map((m) => (m.message_id === messageId ? { ...m, delivery } : m)));
      });
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't send photo."));
    }
  }

  async function onPickFile(file: File | null, asSnap = false) {
    if (!file || !conversationId || !partnerDeviceId) return;
    setError(null);
    uploadAbortRef.current?.abort();
    const abort = new AbortController();
    uploadAbortRef.current = abort;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const validated = validateMediaBytes(bytes, file.type || undefined);
      if (!validated.ok) {
        setError(mediaValidationMessage(validated.reason));
        return;
      }
      const kind = asSnap ? "snap" : validated.kind;
      const uploaded = await encryptAndUploadMedia(
        bytes,
        kind,
        validated.mediaType,
        undefined,
        {
          signal: abort.signal,
          skipValidate: true,
          onProgress: (p) => setUploadStatus(p.state),
        },
      );
      const envelope = JSON.stringify({
        media_id: uploaded.mediaId,
        media_key: encodePublicKey(uploaded.mediaKey),
        nonce: encodePublicKey(uploaded.nonce),
        name_hint: file.name.slice(0, 64),
        mime: validated.mediaType,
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
      setUploadStatus(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setUploadStatus("CANCELLED");
        return;
      }
      setError(userFacingMessage(err, "Media send failed"));
      setUploadStatus("FAILED");
    }
  }

  async function sendVoiceBlob(blob: Blob, durationSeconds: number) {
    if (!conversationId || !partnerDeviceId) throw new Error("Chat is not ready.");
    setError(null);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const mime = (blob.type || "audio/webm").split(";")[0] || "audio/webm";
    const validated = validateMediaBytes(bytes, mime);
    if (!validated.ok) throw new Error(mediaValidationMessage(validated.reason));
    if (durationSeconds > VOICE_MAX_SECONDS) throw new Error(mediaValidationMessage("too_long"));
    const sealed = encryptMedia(bytes);
    const messageId = crypto.randomUUID();
    const preview = JSON.stringify({
      mime: validated.mediaType,
      duration_seconds: durationSeconds,
    });
    await saveMessagePlaintext(messageId, preview).catch(() => undefined);
    await enqueueEncrypted({
      id: messageId,
      conversation_id: conversationId,
      recipient_device_id: partnerDeviceId,
      message_type: "voice_note",
      ciphertext: "",
      protocol_version: 1,
      pending_media: {
        kind: "voice_note",
        ciphertext_b64: encodePublicKey(sealed.ciphertext),
        media_key: encodePublicKey(sealed.mediaKey),
        nonce: encodePublicKey(sealed.nonce),
        ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
        mime: validated.mediaType,
        duration_seconds: durationSeconds,
      },
    });
    stickToBottomRef.current = true;
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    setMessages((prev) => [
      {
        message_id: messageId,
        ciphertext: "",
        created_at: new Date().toISOString(),
        plaintext: preview,
        message_type: "voice_note",
        delivery: offline ? "queued" : "sending",
      },
      ...prev,
    ]);
    void runOutboxFlush().then(async () => {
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
    });
  }

  async function tryOpenSnap(messageId: string, plaintext: string) {
    try {
      const parsed = JSON.parse(plaintext) as {
        media_key?: string;
        nonce?: string;
        mime?: string;
      };
      if (!parsed.media_key || !parsed.nonce) {
        setError("This Snap is missing decryption material.");
        return;
      }
      const listed = await api.listSnaps();
      const hit = listed.snaps?.find((s) => s.message_id === messageId);
      if (!hit || hit.opened_at || (hit.expires_at && Date.parse(hit.expires_at) <= Date.now())) {
        setError("This Snap is no longer available.");
        return;
      }
      setSnapView({
        snapId: hit.snap_id,
        mediaKey: parsed.media_key,
        nonce: parsed.nonce,
        mime: parsed.mime,
      });
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't open this Snap."));
    }
  }

  function tryOpenMedia(plaintext: string) {
    try {
      const parsed = JSON.parse(plaintext) as {
        media_id?: string;
        media_key?: string;
        nonce?: string;
        mime?: string;
      };
      if (parsed.media_id && parsed.media_key && parsed.nonce) {
        setViewer({
          mediaId: parsed.media_id,
          mediaKey: parsed.media_key,
          nonce: parsed.nonce,
          mime: parsed.mime,
        });
      }
    } catch {
      /* not media */
    }
  }

  function deliveryLabel(d?: UiDelivery): string {
    if (!d) return "";
    return copy.delivery[d] ?? "";
  }

  return (
    <PrivacyShield>
      <CallOverlay controller={callRef.current} partnerName={partnerName} />
      <MediaViewer
        open={Boolean(viewer)}
        mediaId={viewer?.mediaId ?? null}
        mediaKey={viewer?.mediaKey ?? null}
        nonce={viewer?.nonce ?? null}
        mimeHint={viewer?.mime}
        onClose={() => setViewer(null)}
      />
      <SnapViewer
        open={Boolean(snapView)}
        snapId={snapView?.snapId ?? null}
        mediaKey={snapView?.mediaKey ?? null}
        nonce={snapView?.nonce ?? null}
        mimeHint={snapView?.mime}
        onClose={() => setSnapView(null)}
      />
      <AppShell>
      <main
        id="main"
        className="qp-chat"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0] ?? null;
          if (file) stageFile(file, false);
        }}
      >
        <header className="qp-chat-header">
          <div className="qp-chat-avatar" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="8" r="3.2" />
              <path d="M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19" />
            </svg>
            <span className="qp-chat-presence" data-on={presence === "online" ? "true" : "false"} />
          </div>
          <h1 className="qp-chat-name">{partnerName}</h1>
          <button type="button" className="qp-chat-iconbtn" disabled={!ready} aria-label="Start voice call" onClick={() => void startCall("audio")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 3h3l1.5 4-2 1.5a12 12 0 0 0 6 6L17 13l4 1.5V18a2 2 0 0 1-2 2A15 15 0 0 1 4 5a2 2 0 0 1 3-2z" /></svg>
          </button>
          <button type="button" className="qp-chat-iconbtn" disabled={!ready} aria-label="Start video call" onClick={() => void startCall("video")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="7" width="12" height="10" rx="2" /><path d="M15 11l6-3v8l-6-3z" /></svg>
          </button>
          <button type="button" className="qp-chat-iconbtn" aria-label="Settings" onClick={() => router.push("/settings")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></svg>
          </button>
        </header>
        <p className="qp-meta" style={{ margin: "0.35rem 0.7rem 0", fontSize: "0.75rem", opacity: 0.8 }}>
          {copy.security.encrypted}
        </p>
          <OfflineBanner online={online} />
          {dragOver ? (
            <p style={{ color: "var(--qp-accent)" }} aria-live="polite">
              Drop file to encrypt & send
            </p>
          ) : null}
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
            {` · ${wsLabel}`}
            {uploadStatus ? ` · Upload: ${uploadStatus}` : ""}
          </p>
          <div
            ref={logRef}
            role="log"
            aria-label="Message history"
            aria-relevant="additions"
            onScroll={() => {
              const el = logRef.current;
              if (!el) return;
              const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
              stickToBottomRef.current = nearBottom;
              if (nearBottom) setUnseenBelow(false);
            }}
            className="qp-chat-log"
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
                const mine = Boolean(myDeviceId && m.sender_device_id === myDeviceId);
                return (
                  <article
                    key={m.message_id}
                    aria-label={`Message at ${m.created_at}`}
                    className={mine ? "qp-bubble qp-bubble--out" : "qp-bubble qp-bubble--in"}
                  >
                    <div style={{ color: "var(--qp-ink-muted)", fontSize: "0.75rem" }}>
                      <time dateTime={m.created_at}>{m.created_at}</time>
                      {m.delivery ? ` · ${deliveryLabel(m.delivery)}` : ""}
                    </div>
                    {localVideoUrl(m.message_id) ? (
                      <video
                        src={localVideoUrl(m.message_id)!}
                        controls
                        playsInline
                        preload="metadata"
                        style={{ maxWidth: 240, maxHeight: 240, borderRadius: 8, display: "block" }}
                        aria-label="Video"
                      />
                    ) : null}
                    {localPhotoUrl(m.message_id) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={localPhotoUrl(m.message_id)!}
                        alt="Photo"
                        style={{ maxWidth: 240, maxHeight: 240, borderRadius: 8, display: "block" }}
                      />
                    ) : null}
                    {parseVoiceNote(m.plaintext, m.message_type) ? (
                      <VoiceNotePlayer
                        messageId={m.message_id}
                        meta={parseVoiceNote(m.plaintext, m.message_type)!}
                      />
                    ) : body ? (
                      <>
                        <SafeLinkCard text={body} />
                        {m.message_type === "snap" || m.plaintext?.includes("view_once") ? (
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => void tryOpenSnap(m.message_id, m.plaintext!)}
                            aria-label="Open Snap"
                          >
                            Open Snap
                          </Button>
                        ) : m.plaintext?.includes("media_id") ? (
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => tryOpenMedia(m.plaintext!)}
                            aria-label="Open attachment"
                          >
                            Open securely
                          </Button>
                        ) : null}
                      </>
                    ) : m.decrypt_error === "LOCAL_COPY_UNAVAILABLE" ? (
                      <div style={{ color: "var(--qp-ink-muted)" }}>
                        Sent from this browser. The text was not kept on this device, so it cannot be shown again.
                      </div>
                    ) : m.decrypt_error ? (
                      <div style={{ color: "var(--qp-danger)" }} role="alert">
                        This message can't be opened. A new message starts a fresh secure session.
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
          {unseenBelow ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                stickToBottomRef.current = true;
                const el = logRef.current;
                if (el) el.scrollTop = el.scrollHeight;
                setUnseenBelow(false);
              }}
            >
              New messages
            </Button>
          ) : null}
          {ready ? (
            <Button type="button" variant="ghost" onClick={() => void loadOlder()} disabled={syncing}>
              Load older messages
            </Button>
          ) : null}
          {toolsOpen ? (
            <div className="qp-chat-tools" role="toolbar" aria-label="Attachments">
              <button type="button" className="qp-chat-iconbtn" aria-label="Insert emoji" onClick={() => setText((t) => `${t}🙂`)}>🙂</button>
              <label className="qp-chat-iconbtn" aria-label="Take photo" style={{ display: "grid", placeItems: "center" }}>
                <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { stageFile(e.target.files?.[0] ?? null, false); e.currentTarget.value = ""; }} />
                ⌕
              </label>
              <label className="qp-chat-iconbtn" aria-label="Attach file" style={{ display: "grid", placeItems: "center" }}>
                <input type="file" hidden accept="image/*,application/pdf,video/mp4,video/webm,video/quicktime" onChange={(e) => { stageFile(e.target.files?.[0] ?? null, false); e.currentTarget.value = ""; }} />
                📄
              </label>
              <label className="qp-chat-iconbtn" aria-label="Snap" style={{ display: "grid", placeItems: "center" }}>
                <input type="file" hidden accept="image/*,video/mp4,video/webm,video/quicktime" onChange={(e) => { stageFile(e.target.files?.[0] ?? null, true); e.currentTarget.value = ""; }} />
                ◎
              </label>
              {stickerKeys.slice(0, 6).map((key) => (
                <button key={key} type="button" className="qp-chat-iconbtn" aria-label={`Send sticker ${key}`} onClick={() => sendSticker(key)}>☺</button>
              ))}
            </div>
          ) : null}
          <form
            onSubmit={send}
            className="qp-chat-composer"
            aria-label="Compose message"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && (e.target as HTMLElement).tagName === "TEXTAREA") {
                e.preventDefault();
                e.currentTarget.requestSubmit();
              }
            }}
          >
            <button type="button" className="qp-chat-iconbtn" aria-expanded={toolsOpen} aria-label={toolsOpen ? "Close attachments" : "Open attachments"} onClick={() => setToolsOpen((v) => !v)}>
              {toolsOpen ? "×" : "+"}
            </button>
            <textarea
              className="qp-chat-input"
              rows={1}
              placeholder="Type here"
              aria-label="Message"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                emitTyping(true);
                if (typingTimer.current) clearTimeout(typingTimer.current);
                typingTimer.current = setTimeout(() => emitTyping(false), 1500);
              }}
            />
            {text.trim() ? (
              <button type="submit" className="qp-chat-iconbtn" disabled={!ready} aria-label="Send message">➤</button>
            ) : (
              <VoiceRecorder compact disabled={!ready} onRecorded={sendVoiceBlob} />
            )}
          </form>
          {uploadStatus === "UPLOADING" || uploadStatus === "ENCRYPTING" ? (
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                uploadAbortRef.current?.abort();
                setUploadStatus("CANCELLED");
              }}
            >
              Cancel upload
            </Button>
          ) : null}
          {videoDraft ? (
            <div style={{ marginTop: "0.75rem", display: "grid", gap: "0.5rem" }}>
              <video
                src={videoDraft.url}
                controls
                playsInline
                preload="metadata"
                aria-label="Video preview"
                style={{ maxWidth: 280, maxHeight: 240, borderRadius: 8 }}
                onLoadedMetadata={(e) => {
                  const duration = e.currentTarget.duration;
                  if (!Number.isFinite(duration)) return;
                  setVideoDraft((prev) => (prev ? { ...prev, duration } : prev));
                }}
              />
              <p style={{ margin: 0, color: "var(--qp-ink-muted)", fontSize: "0.85rem" }}>
                {videoDraft.duration > 0
                  ? `${Math.floor(videoDraft.duration / 60)}:${String(Math.floor(videoDraft.duration) % 60).padStart(2, "0")}`
                  : "Video"}
                {videoDraft.duration > VIDEO_MAX_SECONDS ? " · too long" : ""}
              </p>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <Button type="button" onClick={() => void sendVideoDraft()} aria-label={videoDraft.asSnap ? "Send Snap" : "Send video"}>
                  {videoDraft.asSnap ? "Send Snap" : "Send video"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Cancel video"
                  onClick={() => {
                    URL.revokeObjectURL(videoDraft.url);
                    setVideoDraft(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
          {photoDraft ? (
            <div style={{ marginTop: "0.75rem", display: "grid", gap: "0.5rem" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoDraft.url} alt="Photo preview" style={{ maxWidth: 240, maxHeight: 240, borderRadius: 8 }} />
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <Button type="button" onClick={() => void sendPhotoDraft()} aria-label="Send photo">
                  Send photo
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Cancel photo"
                  onClick={() => {
                    URL.revokeObjectURL(photoDraft.url);
                    setPhotoDraft(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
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
      </main>
      </AppShell>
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

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Screen } from "../src/components/Screen";
import { Stack, useRouter } from "expo-router";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system";
import NetInfo from "@react-native-community/netinfo";
import { decodePublicKey, encodePublicKey, decryptMedia, encryptMedia } from "@quepii/crypto";
import { api } from "../src/lib/api";
import { WS_URL } from "../src/lib/config";
import {
  decodeBytes,
  encodeBytes,
  getMessagingProtocol,
} from "../src/lib/keystore";
import {
  enqueueEncryptedMobile,
  listOutboxMobile,
  requeueFailed,
} from "../src/lib/offline-outbox";
import { onOutboxFlush, runOutboxFlush } from "../src/lib/outbox-controller";
import {
  applyInboundWsMessage,
  syncLatestMessages,
  syncOlderMessages,
  type SyncedChatMessage,
} from "../src/lib/chat-sync";
import { copy } from "@quepii/tokens";
import {
  getAccessToken,
  getDeviceId,
} from "../src/lib/session";
import {
  downloadAndDecryptMedia,
  encryptAndUploadMedia,
  validateMediaBytes,
} from "../src/lib/media";
import { mediaValidationMessage, VIDEO_MAX_SECONDS, VOICE_MAX_SECONDS } from "../src/lib/media-validate";
import { readVoiceCiphertext, writeVoiceCiphertext } from "../src/lib/voice-file";
import { stripJpegExif } from "../src/lib/photo";
import {
  messageSendCopy,
  userFacingMessage,
} from "../src/lib/user-facing-error";
import { applyReceipt, type UiDelivery } from "../src/lib/sync-state";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { StickerPicker } from "../src/components/StickerPicker";
import { ReactionBar } from "../src/components/ReactionBar";
import { SnapViewer } from "../src/components/SnapViewer";
import { CallOverlay } from "../src/components/CallOverlay";
import {
  parseReactionPayload,
  parseStickerKey,
  reactionsForMessage,
  stickerLabel,
} from "../src/lib/sticker-assets";
import { setScreenshotProtection } from "../src/lib/app-lock";
import { createMobileCallController } from "../src/lib/webrtc-call";
import { colors } from "../src/theme";

/**
 * Modules 50–54 — Chat + stickers/reactions/snaps (E2EE + outbox).
 */
export default function ChatScreen() {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [partnerDeviceId, setPartnerDeviceId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState("Partner");
  const [myDeviceId, setMyDeviceId] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [messages, setMessages] = useState<SyncedChatMessage[]>([]);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pageState, setPageState] = useState<"loading" | "ready" | "failed">("loading");
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [presence, setPresence] = useState("offline");
  const [typing, setTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [uploadPhase, setUploadPhase] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<{
    bytes: Uint8Array;
    mime: string;
    name: string;
    asSnap?: boolean;
    durationSeconds?: number;
  } | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [reactTarget, setReactTarget] = useState<string | null>(null);
  const [snapView, setSnapView] = useState<{
    snapId: string;
    mediaKey: string;
    nonce: string;
    mime?: string;
  } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const callRef = useRef(createMobileCallController());
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const recordingRef = useRef<Audio.Recording | null>(null);
  const recordStartedAt = useRef(0);
  const sendingVoice = useRef(false);
  const recordTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uploadCancel = useRef({ cancelled: false });
  const soundRef = useRef<Audio.Sound | null>(null);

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
    void setScreenshotProtection(true);
    return () => {
      void setScreenshotProtection(false);
    };
  }, []);

  useEffect(() => {
    const unsubNet = NetInfo.addEventListener((s) => {
      const isOn = Boolean(s.isConnected && s.isInternetReachable !== false);
      setOnline(isOn);
      if (isOn) void runOutboxFlush();
    });
    const unsubFlush = onOutboxFlush((r) => {
      if (r.sent_ids.length > 0) {
        const sent = new Set(r.sent_ids);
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
    });
    const appSub = AppState.addEventListener("change", (s) => {
      if (s === "active") void runOutboxFlush();
    });
    void runOutboxFlush();
    return () => {
      unsubNet();
      unsubFlush();
      appSub.remove();
    };
  }, []);

  useEffect(() => {
    (async () => {
      if (!(await getAccessToken())) {
        router.replace("/auth");
        return;
      }
      try {
        setPageState("loading");
        const connection = await api.getConnection();
        if (!("id" in connection) || !connection.id) {
          router.replace("/connect");
          return;
        }
        setConversationId(connection.conversation_id);
        setPartnerName(connection.partner.display_name ?? "Partner");
        setMyDeviceId(await getDeviceId());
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
        const { messages: decrypted } = await syncLatestMessages(
          connection.conversation_id,
          [],
        );
        const pending = await listOutboxMobile().catch(() => []);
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
        setMessages(withLocal);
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
    let closed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    (async () => {
      const token = await getAccessToken();
      if (!token || !ready || !conversationId) return;

      function connect() {
        if (closed) return;
        const ws = new WebSocket(`${WS_URL}/v1/ws`, ["quepii", `bearer.${token}`]);
        wsRef.current = ws;
        ws.onopen = () => {
          attempt = 0;
          ws.send(JSON.stringify({ type: "auth", payload: { access_token: token } }));
          void refreshFromServer(conversationId!).then(() => runOutboxFlush());
        };
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type?: string;
              payload?: Record<string, unknown>;
            };
            if (msg.type === "presence" && msg.payload?.state) {
              setPresence(String(msg.payload.state));
            }
            if (msg.type === "typing") setTyping(msg.payload?.state === "start");
            if (
              (msg.type === "message.delivered" || msg.type === "message.read") &&
              msg.payload?.message_id
            ) {
              const status = msg.type === "message.read" ? "read" : "delivered";
              setMessages((prev) => applyReceipt(prev, String(msg.payload!.message_id), status));
            }
            if (msg.type === "message.new" && msg.payload) {
              setMessages((prev) => applyInboundWsMessage(prev, msg.payload!));
              if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
              syncDebounceRef.current = setTimeout(() => {
                void refreshFromServer(conversationId!);
              }, 400);
            }
            if (msg.type === "call.signal" && msg.payload) {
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
          const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5));
          retryTimer = setTimeout(connect, delay);
        };
      }
      connect();
    })();
    const ping = setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: "ping" }));
    }, 25_000);
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
      clearInterval(ping);
      wsRef.current?.close();
      wsRef.current = null;
      void soundRef.current?.unloadAsync();
      soundRef.current = null;
    };
  }, [ready, conversationId, refreshFromServer]);

  function emitTyping(active: boolean) {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify({ type: active ? "typing.start" : "typing.stop", payload: {} }));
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
    if (!conversationId || !partnerDeviceId || !ready) throw new Error("Chat is not ready.");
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
    const messageId = cryptoRandomId();
    const ciphertext = encodeBytes(sealed.ciphertext);
    const protocol_header = encodeBytes(sealed.protocolHeader);
    await enqueueEncryptedMobile({
      id: messageId,
      conversation_id: conversationId,
      recipient_device_id: partnerDeviceId,
      message_type: messageType,
      ciphertext,
      protocol_header,
      protocol_version: 1,
    });
    setMessages((prev) => [
      {
        message_id: messageId,
        ciphertext,
        protocol_header,
        created_at: new Date().toISOString(),
        plaintext,
        delivery: online ? "sending" : "queued",
        message_type: messageType,
      },
      ...prev,
    ]);
    await runOutboxFlush();
    const still = await listOutboxMobile();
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
        offline: !online,
        queued: delivery === "queued",
        retrying: delivery === "retrying",
        failed: delivery === "failed",
      }),
    );
    return messageId;
  }

  async function sendText() {
    if (sending || !text.trim()) return;
    setSending(true);
    setError(null);
    try {
      await sendEncryptedPayload(text.trim(), "text");
      setText("");
      emitTyping(false);
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't send your message."));
    } finally {
      setSending(false);
    }
  }

  async function stageAsset(asset: ImagePicker.ImagePickerAsset, asSnap: boolean) {
    const b64 = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const bytes = base64ToBytes(b64);
    const mime = asset.mimeType || "image/jpeg";
    const check = validateMediaBytes(bytes, mime);
    if (!check.ok) {
      setError(
        check.reason === "too_large"
          ? "That file is too large (max 25 MB)."
          : "This file type isn't supported.",
      );
      return;
    }
    const rawDuration = asset.duration ?? 0;
    const durationSeconds =
      rawDuration > 1000 ? Math.round(rawDuration / 1000) : Math.round(rawDuration);
    setPreviewMeta({
      bytes,
      mime: check.mediaType,
      name: asset.fileName || (check.kind === "video" ? "video" : "attachment"),
      asSnap,
      durationSeconds: durationSeconds || undefined,
    });
  }

  async function pickMedia(asSnap = false) {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library access is needed to attach images.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      quality: 0.85,
    });
    if (result.canceled || !result.assets[0]) return;
    await stageAsset(result.assets[0], asSnap);
  }

  async function takePhoto() {
    setError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError(
        perm.canAskAgain === false
          ? "Camera access is blocked. Enable it in Settings."
          : "Camera access is needed to take a photo.",
      );
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.82,
    });
    if (result.canceled || !result.assets[0]) return;
    await stageAsset(result.assets[0], false);
  }

  async function recordVideo() {
    setError(null);
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (!cam.granted) {
      setError(
        cam.canAskAgain === false
          ? "Camera access is blocked. Enable it in Settings."
          : "Camera access is needed to record a video.",
      );
      return;
    }
    const mic = await Audio.requestPermissionsAsync();
    if (!mic.granted) {
      setError("Microphone access is needed to record a video.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      videoMaxDuration: VIDEO_MAX_SECONDS,
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;
    await stageAsset(result.assets[0], false);
  }

  async function sendSticker(key: string) {
    setError(null);
    try {
      await sendEncryptedPayload(JSON.stringify({ sticker_key: key }), "sticker");
      setStatus("Sticker sent");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't send sticker."));
    }
  }

  async function sendReaction(targetId: string, emoji: string, action: "add" | "remove") {
    setError(null);
    const payload = JSON.stringify({
      reaction: emoji,
      target_message_id: targetId,
      action,
    });
    // Optimistic: reaction messages appear in list after send
    try {
      await sendEncryptedPayload(payload, "reaction");
      setStatus(action === "add" ? "Reaction sent" : "Reaction removed");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't update reaction."));
    }
  }

  async function sendPreview() {
    if (!previewMeta || !conversationId) return;
    uploadCancel.current = { cancelled: false };
    setUploadPhase("ENCRYPTING");
    setError(null);
    const asSnap = Boolean(previewMeta.asSnap);
    try {
      const check = validateMediaBytes(previewMeta.bytes, previewMeta.mime);
      if (!check.ok) throw new Error("unsupported");
      if (check.kind === "video" && partnerDeviceId) {
        if ((previewMeta.durationSeconds ?? 0) > VIDEO_MAX_SECONDS) {
          throw new Error(mediaValidationMessage("video_too_long"));
        }
        const sealed = encryptMedia(previewMeta.bytes);
        const messageId = cryptoRandomId();
        const filePath = await writeVoiceCiphertext(messageId, sealed.ciphertext);
        const preview = JSON.stringify({
          mime: check.mediaType,
          duration_seconds: previewMeta.durationSeconds,
          ...(asSnap ? { view_once: true } : {}),
        });
        await enqueueEncryptedMobile({
          id: messageId,
          conversation_id: conversationId,
          recipient_device_id: partnerDeviceId,
          message_type: asSnap ? "snap" : "media",
          ciphertext: "",
          protocol_version: 1,
          pending_media: {
            kind: asSnap ? "snap" : "video",
            file_path: filePath,
            media_key: encodePublicKey(sealed.mediaKey),
            nonce: encodePublicKey(sealed.nonce),
            ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
            mime: check.mediaType,
            duration_seconds: previewMeta.durationSeconds,
          },
        });
        setMessages((prev) => [
          {
            message_id: messageId,
            ciphertext: "",
            created_at: new Date().toISOString(),
            plaintext: preview,
            message_type: asSnap ? "snap" : "media",
            delivery: online ? "sending" : "queued",
          },
          ...prev,
        ]);
        setPreviewMeta(null);
        setUploadPhase(null);
        void runOutboxFlush();
        return;
      }
      if ((check.kind === "image" || asSnap) && partnerDeviceId) {
        const bytes = stripJpegExif(previewMeta.bytes);
        const sealed = encryptMedia(bytes);
        const messageId = cryptoRandomId();
        const filePath = await writeVoiceCiphertext(messageId, sealed.ciphertext);
        const preview = JSON.stringify({
          mime: check.mediaType,
          ...(asSnap ? { view_once: true } : {}),
        });
        await enqueueEncryptedMobile({
          id: messageId,
          conversation_id: conversationId,
          recipient_device_id: partnerDeviceId,
          message_type: asSnap ? "snap" : "media",
          ciphertext: "",
          protocol_version: 1,
          pending_media: {
            kind: asSnap ? "snap" : "image",
            file_path: filePath,
            media_key: encodePublicKey(sealed.mediaKey),
            nonce: encodePublicKey(sealed.nonce),
            ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
            mime: check.mediaType,
          },
        });
        setMessages((prev) => [
          {
            message_id: messageId,
            ciphertext: "",
            created_at: new Date().toISOString(),
            plaintext: preview,
            message_type: asSnap ? "snap" : "media",
            delivery: online ? "sending" : "queued",
          },
          ...prev,
        ]);
        setPreviewMeta(null);
        setUploadPhase(null);
        void runOutboxFlush();
        return;
      }
      setUploadPhase("UPLOADING");
      const uploaded = await encryptAndUploadMedia(
        previewMeta.bytes,
        asSnap ? "snap" : check.kind,
        check.mediaType,
        undefined,
        uploadCancel.current,
      );
      if (uploadCancel.current.cancelled) {
        setUploadPhase(null);
        return;
      }
      const envelope = JSON.stringify({
        media_id: uploaded.mediaId,
        media_key: encodePublicKey(uploaded.mediaKey),
        nonce: encodePublicKey(uploaded.nonce),
        name_hint: previewMeta.name.slice(0, 64),
        view_once: asSnap,
      });
      setUploadPhase("SENDING");
      const messageId = await sendEncryptedPayload(envelope, asSnap ? "snap" : "media");
      await api.linkMessageMedia(messageId, uploaded.mediaId);
      if (asSnap) {
        await api.createSnap({
          message_id: messageId,
          media_id: uploaded.mediaId,
          conversation_id: conversationId,
          view_once: true,
        });
        setStatus("Snap sent");
      } else {
        setStatus("Encrypted attachment sent");
      }
      setPreviewMeta(null);
      setUploadPhase(null);
    } catch (err) {
      if (err instanceof Error && err.message === "CANCELLED") {
        setUploadPhase(null);
        return;
      }
      setUploadPhase(null);
      setError(userFacingMessage(err, "Couldn't send attachment."));
    }
  }

  function cancelUpload() {
    uploadCancel.current.cancelled = true;
    setUploadPhase("CANCELLED");
    setPreviewMeta(null);
    setTimeout(() => setUploadPhase(null), 500);
  }

  async function startRecording() {
    setError(null);
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        setError(
          perm.canAskAgain === false
            ? "Microphone access is permanently denied. Enable it in Settings."
            : "Microphone access is needed for voice notes.",
        );
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );
      recordingRef.current = recording;
      setRecording(true);
      recordStartedAt.current = Date.now();
      setRecordSecs(0);
      recordTimer.current = setInterval(() => {
        const sec = Math.floor((Date.now() - recordStartedAt.current) / 1000);
        setRecordSecs(sec);
        if (sec >= VOICE_MAX_SECONDS) void sendRecording();
      }, 200);
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't start recording."));
    }
  }

  async function cancelRecording() {
    if (recordTimer.current) clearInterval(recordTimer.current);
    try {
      await recordingRef.current?.stopAndUnloadAsync();
    } catch {
      /* ignore */
    }
    recordingRef.current = null;
    setRecording(false);
    setRecordSecs(0);
  }

  async function sendRecording() {
    if (sendingVoice.current) return;
    if (!recordingRef.current || !conversationId || !partnerDeviceId) return;
    sendingVoice.current = true;
    if (recordTimer.current) clearInterval(recordTimer.current);
    const duration = Math.min(
      VOICE_MAX_SECONDS,
      Math.max(1, Math.round((Date.now() - recordStartedAt.current) / 1000)),
    );
    setRecording(false);
    try {
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      if (!uri) throw new Error("missing recording");
      const b64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const bytes = base64ToBytes(b64);
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
      const validated = validateMediaBytes(bytes, "audio/m4a");
      if (!validated.ok) throw new Error(mediaValidationMessage(validated.reason));
      const sealed = encryptMedia(bytes);
      const messageId = cryptoRandomId();
      const filePath = await writeVoiceCiphertext(messageId, sealed.ciphertext);
      const preview = JSON.stringify({
        mime: "audio/m4a",
        duration_seconds: duration,
      });
      await enqueueEncryptedMobile({
        id: messageId,
        conversation_id: conversationId,
        recipient_device_id: partnerDeviceId,
        message_type: "voice_note",
        ciphertext: "",
        protocol_version: 1,
        pending_media: {
          kind: "voice_note",
          file_path: filePath,
          media_key: encodePublicKey(sealed.mediaKey),
          nonce: encodePublicKey(sealed.nonce),
          ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
          mime: "audio/m4a",
          duration_seconds: duration,
        },
      });
      setMessages((prev) => [
        {
          message_id: messageId,
          ciphertext: "",
          created_at: new Date().toISOString(),
          plaintext: preview,
          message_type: "voice_note",
          delivery: online ? "sending" : "queued",
        },
        ...prev,
      ]);
      setRecordSecs(0);
      sendingVoice.current = false;
      void runOutboxFlush().then(async () => {
        const still = await listOutboxMobile();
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
    } catch (err) {
      sendingVoice.current = false;
      setError(userFacingMessage(err, "Couldn't send voice note."));
    }
  }

  const olderExhausted = useRef(false);
  const olderLoading = useRef(false);

  async function loadOlder() {
    if (!conversationId || olderExhausted.current || olderLoading.current) return;
    olderLoading.current = true;
    setSyncing(true);
    try {
      const { messages: next, exhausted } = await syncOlderMessages(conversationId, messagesRef.current);
      setMessages(next);
      if (exhausted) olderExhausted.current = true;
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't load older messages."));
    } finally {
      olderLoading.current = false;
      setSyncing(false);
    }
  }

  async function retryMessage(id: string) {
    await requeueFailed(id);
    setMessages((prev) =>
      prev.map((m) => (m.message_id === id ? { ...m, delivery: "retrying" } : m)),
    );
    await runOutboxFlush();
  }

  function deliveryLabel(d?: UiDelivery): string {
    if (!d) return "";
    return copy.delivery[d] ?? "";
  }

  async function playBytes(plain: Uint8Array, mime: string) {
    await soundRef.current?.unloadAsync();
    let binary = "";
    for (let i = 0; i < plain.length; i++) binary += String.fromCharCode(plain[i]!);
    const b64 = typeof btoa !== "undefined" ? btoa(binary) : Buffer.from(plain).toString("base64");
    const { sound } = await Audio.Sound.createAsync({
      uri: `data:${mime};base64,${b64}`,
    });
    soundRef.current = sound;
    await sound.playAsync();
    setStatus("Playing voice note");
  }

  async function playQueuedVoice(messageId: string) {
    const row = (await listOutboxMobile()).find((item) => item.id === messageId);
    const pending = row?.pending_media;
    if (!pending?.file_path) {
      setError("This voice note isn't ready to play yet.");
      return;
    }
    try {
      const sealed = await readVoiceCiphertext(pending.file_path);
      const plain = decryptMedia(
        sealed,
        decodePublicKey(pending.media_key),
        decodePublicKey(pending.nonce),
      );
      await playBytes(plain, pending.mime || "audio/m4a");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't open attachment."));
    }
  }

  async function openEncryptedMedia(plaintext: string, isVoice: boolean) {
    try {
      const parsed = JSON.parse(plaintext) as {
        media_id?: string;
        media_key?: string;
        nonce?: string;
        mime?: string;
      };
      if (!parsed.media_id || !parsed.media_key || !parsed.nonce) return;
      const plain = await downloadAndDecryptMedia(
        parsed.media_id,
        decodePublicKey(parsed.media_key),
        decodePublicKey(parsed.nonce),
      );
      if (isVoice || parsed.mime?.startsWith("audio/")) {
        await playBytes(plain, parsed.mime ?? "audio/m4a");
        return;
      }
      // Images/other: share sheet keeps plaintext off disk persistence path when possible
      setStatus("Media decrypted on this device");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't open attachment."));
    }
  }

  function renderBody(m: SyncedChatMessage) {
    if (m.decrypt_error === "LOCAL_COPY_UNAVAILABLE") {
      return (
        <Text style={styles.muted}>
          Sent from this phone. The text was not kept on this device, so it cannot be shown again.
        </Text>
      );
    }
    if (m.decrypt_error) {
      return (
        <Text style={styles.danger}>
          This message can't be opened. A new message starts a fresh secure session.
        </Text>
      );
    }
    if (!m.plaintext) {
      return <Text style={styles.muted}>Encrypted message…</Text>;
    }
    if (m.message_type === "reaction") {
      const r = parseReactionPayload(m.plaintext);
      if (r) {
        return (
          <Text style={styles.muted}>
            Reacted {r.reaction} {r.action === "remove" ? "(removed)" : ""}
          </Text>
        );
      }
    }
    const stickerKey = parseStickerKey(m.plaintext);
    if (stickerKey || m.message_type === "sticker") {
      const key = stickerKey ?? "sticker";
      return (
        <Text style={styles.sticker} accessibilityLabel={`Sticker ${key}`}>
          {stickerLabel(key)}
        </Text>
      );
    }
    try {
      const parsed = JSON.parse(m.plaintext) as {
        media_id?: string;
        duration_seconds?: number;
        name_hint?: string;
        view_once?: boolean;
        media_key?: string;
        nonce?: string;
        snap_id?: string;
      };
      if (parsed.duration_seconds != null && !parsed.media_id) {
        return (
          <View>
            <Text style={styles.ink}>Voice note · {parsed.duration_seconds}s</Text>
            <Pressable
              style={styles.ctaSmall}
              onPress={() => void playQueuedVoice(m.message_id)}
              accessibilityRole="button"
              accessibilityLabel="Play voice note"
            >
              <Text style={styles.ctaText}>Play</Text>
            </Pressable>
          </View>
        );
      }
      if (parsed.media_id) {
        const isVoice = m.message_type === "voice_note" || parsed.duration_seconds != null;
        const isSnap = m.message_type === "snap" || parsed.view_once;
        if (isSnap) {
          return (
            <View>
              <Text style={styles.ink}>Snap</Text>
              <Text style={styles.muted}>Tap to open · view once</Text>
              <Pressable
                style={styles.snapOpen}
                onPress={() => {
                  if (!parsed.media_key || !parsed.nonce) {
                    setError("This Snap is missing decryption material.");
                    return;
                  }
                  // Prefer server snap list match by message_id when available
                  void (async () => {
                    try {
                      const listed = await api.listSnaps();
                      const hit = listed.snaps?.find((s) => s.message_id === m.message_id);
                      if (!hit) {
                        setError("This Snap is no longer available.");
                        return;
                      }
                      setSnapView({
                        snapId: hit.snap_id,
                        mediaKey: parsed.media_key!,
                        nonce: parsed.nonce!,
                        mime: (parsed as { mime?: string }).mime,
                      });
                    } catch (err) {
                      setError(userFacingMessage(err, "Couldn't open Snap."));
                    }
                  })();
                }}
                accessibilityRole="button"
                accessibilityLabel="Open Snap"
              >
                <Text style={styles.ctaText}>Open Snap</Text>
              </Pressable>
            </View>
          );
        }
        return (
          <View>
            <Text style={styles.ink}>
              {isVoice
                ? `Voice note${parsed.duration_seconds ? ` · ${parsed.duration_seconds}s` : ""}`
                : `Attachment${parsed.name_hint ? `: ${parsed.name_hint}` : ""}`}
            </Text>
            <Text style={styles.muted}>{copy.security.encrypted}</Text>
            {m.plaintext ? (
              <Pressable
                style={styles.ctaSmall}
                onPress={() => void openEncryptedMedia(m.plaintext!, isVoice)}
                accessibilityRole="button"
                accessibilityLabel={isVoice ? "Play voice note" : "Open attachment"}
              >
                <Text style={styles.ctaText}>{isVoice ? "Play" : "Open securely"}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      }
    } catch {
      /* plain text */
    }
    const reactions = reactionsForMessage(messages, m.message_id);
    return (
      <View>
        <Text style={styles.ink}>{m.plaintext}</Text>
        {reactions.size ? (
          <Text style={styles.reactionStrip} accessibilityLabel="Reactions">
            {[...reactions.entries()].map(([e, n]) => `${e}${n > 1 ? n : ""}`).join(" ")}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <Screen style={styles.safe} edges={["top", "left", "right"]}>
      <CallOverlay controller={callRef.current} partnerName={partnerName} />
      <Stack.Screen
        options={{
          title: partnerName,
          headerStyle: { backgroundColor: "#4a2c1c" },
          headerTintColor: "#f7f4ef",
          headerTitleStyle: { fontWeight: "700" },
          headerRight: () => (
            <View style={{ flexDirection: "row", gap: 10, marginRight: 8 }}>
              <Pressable
                onPress={() => void callRef.current.startOutgoing("audio", partnerDeviceId)}
                accessibilityRole="button"
                accessibilityLabel="Start audio call"
                disabled={!ready}
              >
                <Text style={{ color: colors.accent }}>Call</Text>
              </Pressable>
              <Pressable
                onPress={() => void callRef.current.startOutgoing("video", partnerDeviceId)}
                accessibilityRole="button"
                accessibilityLabel="Start video call"
                disabled={!ready}
              >
                <Text style={{ color: colors.accent }}>Video</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push("/settings")}
                accessibilityRole="button"
                accessibilityLabel="Settings"
              >
                <Text style={{ color: colors.muted }}>Settings</Text>
              </Pressable>
            </View>
          ),
        }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={88}
      >
        <View style={styles.pad}>
          {!online ? (
            <AsyncStateBanner
              state="offline"
              description="Messages will be sent when you're back online."
            />
          ) : null}
          {pageState === "loading" ? <AsyncStateBanner state="loading" /> : null}
          {pageState === "failed" ? (
            <AsyncStateBanner
              state="failed"
              description={error ?? undefined}
              onRetry={() => router.replace("/")}
            />
          ) : null}
          {syncing ? (
            <AsyncStateBanner state="loading" title="Syncing" description="Updating conversation…" />
          ) : null}
          <Text style={styles.meta} accessibilityLiveRegion="polite">
            {presence}
            {typing ? " · typing…" : ""}
            {uploadPhase ? ` · ${uploadPhase.toLowerCase()}…` : ""}
          </Text>

          {previewMeta ? (
            <View style={styles.preview}>
              <Text style={styles.ink}>
                Ready to send{previewMeta.asSnap ? " as Snap" : ""}: {previewMeta.name}
              </Text>
              <Text style={styles.muted}>
                {(previewMeta.bytes.byteLength / 1024).toFixed(0)} KB · {previewMeta.mime}
              </Text>
              <View style={styles.row}>
                <Pressable style={styles.ghost} onPress={cancelUpload} accessibilityRole="button">
                  <Text style={styles.ghostText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={styles.ctaSmall}
                  onPress={() => void sendPreview()}
                  disabled={Boolean(uploadPhase)}
                  accessibilityRole="button"
                >
                  <Text style={styles.ctaText}>
                    {previewMeta.asSnap ? "Send Snap" : "Encrypt & send"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <FlatList
            style={{ flex: 1 }}
            data={messages}
            inverted
            keyExtractor={(m) => m.message_id}
            onEndReached={() => void loadOlder()}
            onEndReachedThreshold={0.2}
            initialNumToRender={16}
            maxToRenderPerBatch={12}
            windowSize={7}
            removeClippedSubviews={Platform.OS === "android"}
            ListEmptyComponent={
              ready ? (
                <AsyncStateBanner
                  state="empty"
                  title="No messages yet"
                  description="Say hello — messages are end-to-end encrypted."
                />
              ) : null
            }
            renderItem={({ item: m }) => (
              <Pressable
                style={[
                  styles.bubble,
                  myDeviceId && m.sender_device_id === myDeviceId ? styles.bubbleOut : styles.bubbleIn,
                ]}
                accessibilityLabel={`Message ${deliveryLabel(m.delivery)}`}
                onLongPress={() => {
                  if (m.message_type === "reaction") return;
                  setReactTarget(m.message_id);
                }}
                delayLongPress={350}
              >
                <Text style={styles.time}>
                  {new Date(m.created_at).toLocaleString()}
                  {m.delivery ? ` · ${deliveryLabel(m.delivery)}` : ""}
                </Text>
                {renderBody(m)}
                {m.delivery === "failed" ? (
                  <Pressable onPress={() => void retryMessage(m.message_id)} accessibilityRole="button">
                    <Text style={styles.retry}>Try again</Text>
                  </Pressable>
                ) : null}
              </Pressable>
            )}
          />

          {recording ? (
            <View style={styles.preview}>
              <Text style={styles.ink} accessibilityLabel={`Recording ${recordSecs} seconds`}>
                Recording {Math.floor(recordSecs / 60)}:{String(recordSecs % 60).padStart(2, "0")}
              </Text>
              <View style={styles.row}>
                <Pressable style={styles.ghost} onPress={() => void cancelRecording()}>
                  <Text style={[styles.ghostText, { color: colors.danger }]}>Cancel</Text>
                </Pressable>
                <Pressable style={styles.ctaSmall} onPress={() => void sendRecording()}>
                  <Text style={styles.ctaText}>Send voice note</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {toolsOpen ? (
            <View style={styles.composer}>
            <Pressable
              style={styles.iconBtn}
              onPress={() => setStickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Open stickers"
            >
              <Text style={styles.iconTxt}>☺</Text>
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void pickMedia(false)}
              accessibilityRole="button"
              accessibilityLabel="Attach file"
            >
              <Text style={styles.iconTxt}>＋</Text>
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void recordVideo()}
              accessibilityRole="button"
              accessibilityLabel="Record video"
            >
              <Text style={styles.iconTxt}>▶</Text>
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void takePhoto()}
              accessibilityRole="button"
              accessibilityLabel="Take photo"
            >
              <Text style={styles.iconTxt}>◉</Text>
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void pickMedia(true)}
              accessibilityRole="button"
              accessibilityLabel="Send Snap"
            >
              <Text style={styles.iconTxt}>◎</Text>
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void startRecording()}
              accessibilityRole="button"
              accessibilityLabel="Record voice note"
              disabled={recording}
            >
              <Text style={styles.iconTxt}>🎙</Text>
            </Pressable>
            </View>
          ) : null}
          <View style={styles.composer}>
            <Pressable
              style={styles.iconBtn}
              onPress={() => setToolsOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={toolsOpen ? "Close attachments" : "Open attachments"}
            >
              <Text style={styles.iconTxt}>{toolsOpen ? "×" : "+"}</Text>
            </Pressable>
            <TextInput
              style={styles.input}
              placeholder="Type here"
              placeholderTextColor={colors.muted}
              value={text}
              multiline
              onChangeText={(v) => {
                setText(v);
                emitTyping(true);
                if (typingTimer.current) clearTimeout(typingTimer.current);
                typingTimer.current = setTimeout(() => emitTyping(false), 1500);
              }}
              accessibilityLabel="Message"
            />
            {text.trim() ? (
              <Pressable
                style={[styles.send, (!ready || sending) && { opacity: 0.5 }]}
                onPress={() => void sendText()}
                disabled={!ready || sending}
                accessibilityRole="button"
                accessibilityLabel="Send message"
              >
                {sending ? <ActivityIndicator color={colors.accentInk} /> : <Text style={styles.ctaText}>➤</Text>}
              </Pressable>
            ) : (
              <Pressable
                style={styles.iconBtn}
                onPress={() => void startRecording()}
                disabled={!ready || recording}
                accessibilityRole="button"
                accessibilityLabel="Record voice note"
              >
                <Text style={styles.iconTxt}>🎙</Text>
              </Pressable>
            )}
          </View>
          {status ? <Text style={styles.status}>{status}</Text> : null}
          {error ? (
            <Text style={styles.danger} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
      <StickerPicker
        visible={stickerOpen}
        onClose={() => setStickerOpen(false)}
        onSelect={(key) => void sendSticker(key)}
      />
      <ReactionBar
        visible={Boolean(reactTarget)}
        onClose={() => setReactTarget(null)}
        onSelect={(emoji) => {
          if (reactTarget) void sendReaction(reactTarget, emoji, "add");
        }}
        onRemove={() => {
          if (reactTarget) void sendReaction(reactTarget, "❤️", "remove");
        }}
      />
      <SnapViewer
        visible={Boolean(snapView)}
        snapId={snapView?.snapId ?? null}
        mediaKeyB64={snapView?.mediaKey}
        nonceB64={snapView?.nonce}
        mime={snapView?.mime}
        onClose={() => setSnapView(null)}
      />
    </Screen>
  );
}

function cryptoRandomId(): string {
  const g = globalThis as {
    crypto?: { randomUUID?: () => string; getRandomValues?: (bytes: Uint8Array) => Uint8Array };
  };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (g.crypto?.getRandomValues) g.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = typeof atob !== "undefined" ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  pad: { flex: 1, paddingHorizontal: 12, paddingBottom: 8 },
  meta: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  bubble: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 10,
    marginVertical: 6,
    maxWidth: "78%",
  },
  bubbleIn: { alignSelf: "flex-start", borderBottomLeftRadius: 4 },
  bubbleOut: { alignSelf: "flex-end", borderBottomRightRadius: 4 },
  time: { color: colors.muted, fontSize: 11, marginBottom: 4 },
  ink: { color: "#1c140e", fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13 },
  danger: { color: colors.danger, marginTop: 4 },
  retry: { color: colors.accent, marginTop: 8, fontWeight: "700" },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    paddingTop: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.ink,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    maxHeight: 120,
    fontSize: 16,
  },
  send: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: "center",
  },
  ctaText: { color: colors.accentInk, fontWeight: "700" },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  iconTxt: { color: colors.ink, fontSize: 18 },
  status: { color: colors.accent, fontSize: 13, marginTop: 4 },
  preview: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  row: { flexDirection: "row", gap: 10 },
  ghost: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  ghostText: { color: colors.ink, fontWeight: "600" },
  ctaSmall: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sticker: { fontSize: 48, lineHeight: 56 },
  reactionStrip: { color: colors.ink, marginTop: 6, fontSize: 16 },
  snapOpen: {
    marginTop: 8,
    alignSelf: "flex-start",
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
});

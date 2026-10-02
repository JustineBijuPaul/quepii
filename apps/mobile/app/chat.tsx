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
import { decodePublicKey, encodePublicKey } from "@quepii/crypto";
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
  syncLatestMessages,
  syncOlderMessages,
  type SyncedChatMessage,
} from "../src/lib/chat-sync";
import {
  clearLocalClientState,
  getAccessToken,
} from "../src/lib/session";
import {
  encryptAndUploadMedia,
  validateMediaBytes,
} from "../src/lib/media";
import {
  messageSendCopy,
  userFacingMessage,
} from "../src/lib/user-facing-error";
import type { UiDelivery } from "../src/lib/sync-state";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { colors } from "../src/theme";

/**
 * Modules 50–52 — Mobile chat with E2EE, outbox, sync, media, voice notes.
 */
export default function ChatScreen() {
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [partnerDeviceId, setPartnerDeviceId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState("Partner");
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
  } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const recordingRef = useRef<Audio.Recording | null>(null);
  const recordTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uploadCancel = useRef({ cancelled: false });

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
    const unsubNet = NetInfo.addEventListener((s) => {
      const isOn = Boolean(s.isConnected && s.isInternetReachable !== false);
      setOnline(isOn);
      if (isOn) void runOutboxFlush();
    });
    const unsubFlush = onOutboxFlush((r) => {
      if (r.sent > 0) {
        setStatus(messageSendCopy({}));
        setMessages((prev) =>
          prev.map((m) =>
            m.delivery === "queued" || m.delivery === "sending" || m.delivery === "retrying"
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
            if (msg.type === "message.new") void refreshFromServer(conversationId!);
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
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      wsRef.current?.close();
      wsRef.current = null;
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

  async function pickMedia() {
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
    const asset = result.assets[0];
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
    setPreviewMeta({ bytes, mime: check.mediaType, name: asset.fileName || "attachment" });
  }

  async function sendPreview() {
    if (!previewMeta || !conversationId) return;
    uploadCancel.current = { cancelled: false };
    setUploadPhase("ENCRYPTING");
    setError(null);
    try {
      const check = validateMediaBytes(previewMeta.bytes, previewMeta.mime);
      if (!check.ok) throw new Error("unsupported");
      setUploadPhase("UPLOADING");
      const uploaded = await encryptAndUploadMedia(
        previewMeta.bytes,
        check.kind,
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
      });
      setUploadPhase("SENDING");
      const messageId = await sendEncryptedPayload(envelope, "media");
      await api.linkMessageMedia(messageId, uploaded.mediaId);
      setStatus("Encrypted attachment sent");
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
      setRecordSecs(0);
      recordTimer.current = setInterval(() => setRecordSecs((s) => s + 1), 1000);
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
    if (!recordingRef.current) return;
    if (recordTimer.current) clearInterval(recordTimer.current);
    setRecording(false);
    setUploadPhase("PREPARING");
    try {
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      recordingRef.current = null;
      if (!uri) throw new Error("missing recording");
      const b64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const bytes = base64ToBytes(b64);
      // Wipe temporary raw file
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
      setUploadPhase("ENCRYPTING");
      const uploaded = await encryptAndUploadMedia(
        bytes,
        "voice_note",
        "audio/m4a",
        Math.max(1, recordSecs),
      );
      const envelope = JSON.stringify({
        media_id: uploaded.mediaId,
        media_key: encodePublicKey(uploaded.mediaKey),
        nonce: encodePublicKey(uploaded.nonce),
        duration_seconds: recordSecs,
      });
      setUploadPhase("SENDING");
      const messageId = await sendEncryptedPayload(envelope, "voice_note");
      await api.linkMessageMedia(messageId, uploaded.mediaId);
      setStatus("Voice note sent");
      setRecordSecs(0);
      setUploadPhase(null);
    } catch (err) {
      setUploadPhase(null);
      setError(userFacingMessage(err, "Couldn't send voice note."));
    }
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

  async function retryMessage(id: string) {
    await requeueFailed(id);
    setMessages((prev) =>
      prev.map((m) => (m.message_id === id ? { ...m, delivery: "retrying" } : m)),
    );
    await runOutboxFlush();
  }

  async function logout() {
    await clearLocalClientState();
    router.replace("/auth");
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

  function renderBody(m: SyncedChatMessage) {
    if (m.decrypt_error) {
      return <Text style={styles.danger}>Unable to decrypt securely</Text>;
    }
    if (!m.plaintext) {
      return <Text style={styles.muted}>Encrypted message…</Text>;
    }
    try {
      const parsed = JSON.parse(m.plaintext) as {
        media_id?: string;
        duration_seconds?: number;
        name_hint?: string;
        sticker_key?: string;
      };
      if (parsed.media_id) {
        const isVoice = m.message_type === "voice_note" || parsed.duration_seconds != null;
        return (
          <View>
            <Text style={styles.ink}>
              {isVoice
                ? `Voice note${parsed.duration_seconds ? ` · ${parsed.duration_seconds}s` : ""}`
                : `Attachment${parsed.name_hint ? `: ${parsed.name_hint}` : ""}`}
            </Text>
            <Text style={styles.muted}>Encrypted media (decrypts on this device)</Text>
          </View>
        );
      }
      if (parsed.sticker_key) {
        return <Text style={styles.ink}>Sticker: {parsed.sticker_key}</Text>;
      }
    } catch {
      /* plain text */
    }
    return <Text style={styles.ink}>{m.plaintext}</Text>;
  }

  return (
    <Screen style={styles.safe} edges={["top", "left", "right"]}>
      <Stack.Screen
        options={{
          title: partnerName,
          headerRight: () => (
            <Pressable onPress={logout} accessibilityRole="button" accessibilityLabel="Sign out">
              <Text style={{ color: colors.muted, marginRight: 8 }}>Sign out</Text>
            </Pressable>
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
              <Text style={styles.ink}>Ready to send: {previewMeta.name}</Text>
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
                  <Text style={styles.ctaText}>Encrypt & send</Text>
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
              <View style={styles.bubble} accessibilityLabel={`Message ${deliveryLabel(m.delivery)}`}>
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
              </View>
            )}
          />

          {recording ? (
            <View style={styles.preview}>
              <Text style={styles.ink}>Recording… {recordSecs}s</Text>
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

          <View style={styles.composer}>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void pickMedia()}
              accessibilityRole="button"
              accessibilityLabel="Attach file"
            >
              <Text style={styles.iconTxt}>＋</Text>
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
            <TextInput
              style={styles.input}
              placeholder="Write something private"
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
            <Pressable
              style={[styles.send, (!ready || sending || !text.trim()) && { opacity: 0.5 }]}
              onPress={() => void sendText()}
              disabled={!ready || sending || !text.trim()}
              accessibilityRole="button"
              accessibilityLabel="Send message"
            >
              {sending ? (
                <ActivityIndicator color={colors.accentInk} />
              ) : (
                <Text style={styles.ctaText}>Send</Text>
              )}
            </Pressable>
          </View>
          {status ? <Text style={styles.status}>{status}</Text> : null}
          {error ? (
            <Text style={styles.danger} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function cryptoRandomId(): string {
  // React Native / Expo
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  return `m-${Date.now()}-${Math.random().toString(16).slice(2)}`;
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
    borderRadius: 14,
    padding: 12,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  time: { color: colors.muted, fontSize: 11, marginBottom: 4 },
  ink: { color: colors.ink, fontSize: 15, lineHeight: 21 },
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
});

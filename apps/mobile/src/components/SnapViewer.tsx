import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ResizeMode, Video } from "expo-av";
import { decodePublicKey } from "@quepii/crypto";
import { api } from "../lib/api";
import { setScreenshotProtection } from "../lib/app-lock";
import { downloadAndDecryptMedia } from "../lib/media";
import { userFacingMessage } from "../lib/user-facing-error";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  snapId: string | null;
  mediaKeyB64?: string;
  nonceB64?: string;
  mime?: string;
  onClose: () => void;
};

const VIEW_MS = 8_000;

/**
 * Module 54 — Ephemeral snap viewer.
 * Opens via server openSnap (authoritative), decrypts locally, does not persist plaintext.
 * The 8 second timer is display only. Replay is denied by the server.
 */
export function SnapViewer({ visible, snapId, mediaKeyB64, nonceB64, mime, onClose }: Props) {
  const [phase, setPhase] = useState<"idle" | "opening" | "ready" | "expired" | "failed">(
    "idle",
  );
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(VIEW_MS / 1000);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!visible) return;
    void setScreenshotProtection(true);
    return () => {
      void setScreenshotProtection(false);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !snapId) {
      setPhase("idle");
      setUri(null);
      setError(null);
      return;
    }
    let cancelled = false;
    const timeout = setTimeout(() => {
      if (cancelled) return;
      setPhase("failed");
      setError("Couldn't open this Snap. Try again.");
    }, 20_000);
    (async () => {
      setPhase("opening");
      setError(null);
      try {
        const opened = await api.openSnap(snapId);
        if (!mediaKeyB64 || !nonceB64) {
          throw new Error("Missing decryption material");
        }
        const plain = await downloadAndDecryptMedia(
          opened.media_id,
          decodePublicKey(mediaKeyB64),
          decodePublicKey(nonceB64),
        );
        if (cancelled) return;
        clearTimeout(timeout);
        let binary = "";
        for (let i = 0; i < plain.length; i++) binary += String.fromCharCode(plain[i]!);
        const b64 =
          typeof btoa !== "undefined"
            ? btoa(binary)
            : Buffer.from(plain).toString("base64");
        const type = mime?.startsWith("video/") ? mime : "image/jpeg";
        setUri(`data:${type};base64,${b64}`);
        setPhase("ready");
      } catch (err) {
        if (cancelled) return;
        clearTimeout(timeout);
        const msg = err instanceof Error ? err.message.toLowerCase() : "";
        if (msg.includes("expired") || msg.includes("already")) {
          setPhase("expired");
          setError("This Snap is no longer available.");
        } else {
          setPhase("failed");
          setError(userFacingMessage(err, "Couldn't open this Snap."));
        }
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      setUri(null);
    };
  }, [visible, snapId, mediaKeyB64, nonceB64, mime]);

  useEffect(() => {
    if (phase !== "ready") return;
    const started = Date.now();
    const tick = setInterval(() => {
      setLeft(Math.max(0, Math.ceil((VIEW_MS - (Date.now() - started)) / 1000)));
    }, 250);
    const done = setTimeout(() => onCloseRef.current(), VIEW_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
  }, [phase]);

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          style={styles.close}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close Snap"
        >
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
        <Text style={styles.badge}>{phase === "ready" ? `Snap · ${left}s` : "Snap · view once"}</Text>
        {phase === "opening" ? (
          <ActivityIndicator color={colors.accent} size="large" />
        ) : null}
        {phase === "ready" && uri && mime?.startsWith("video/") ? (
          <Video
            source={{ uri }}
            style={styles.image}
            shouldPlay
            resizeMode={ResizeMode.CONTAIN}
            accessibilityLabel="Snap video"
          />
        ) : null}
        {phase === "ready" && uri && !mime?.startsWith("video/") ? (
          <Image source={{ uri }} style={styles.image} resizeMode="contain" accessibilityLabel="Snap photo" />
        ) : null}
        {(phase === "expired" || phase === "failed") && error ? (
          <Text style={styles.err} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Text style={styles.hint}>
          Snaps are ephemeral. This screen asks the system to hide screenshots where the phone supports it. That does not stop another camera, or a device that ignores the request.
        </Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  close: { position: "absolute", top: 54, right: 20, zIndex: 2, minHeight: 44, justifyContent: "center" },
  closeText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  badge: { position: "absolute", top: 58, left: 20, color: colors.accent, fontWeight: "700" },
  image: { width: "100%", height: "70%" },
  err: { color: colors.danger, textAlign: "center", paddingHorizontal: 24 },
  hint: { color: "#888", fontSize: 12, textAlign: "center", position: "absolute", bottom: 40, paddingHorizontal: 24 },
});

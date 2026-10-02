import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { decodePublicKey } from "@quepii/crypto";
import { api } from "../lib/api";
import { downloadAndDecryptMedia } from "../lib/media";
import { userFacingMessage } from "../lib/user-facing-error";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  snapId: string | null;
  mediaKeyB64?: string;
  nonceB64?: string;
  onClose: () => void;
};

/**
 * Module 54 — Ephemeral snap viewer.
 * Opens via server openSnap (authoritative), decrypts locally, does not persist plaintext.
 */
export function SnapViewer({ visible, snapId, mediaKeyB64, nonceB64, onClose }: Props) {
  const [phase, setPhase] = useState<"idle" | "opening" | "ready" | "expired" | "failed">(
    "idle",
  );
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !snapId) {
      setPhase("idle");
      setUri(null);
      setError(null);
      return;
    }
    let cancelled = false;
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
        // In-memory data URI only — not written to disk
        let binary = "";
        for (let i = 0; i < plain.length; i++) binary += String.fromCharCode(plain[i]!);
        const b64 =
          typeof btoa !== "undefined"
            ? btoa(binary)
            : Buffer.from(plain).toString("base64");
        setUri(`data:image/jpeg;base64,${b64}`);
        setPhase("ready");
      } catch (err) {
        if (cancelled) return;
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
      setUri(null);
    };
  }, [visible, snapId, mediaKeyB64, nonceB64]);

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
        <Text style={styles.badge}>Snap · view once</Text>
        {phase === "opening" ? (
          <ActivityIndicator color={colors.accent} size="large" />
        ) : null}
        {phase === "ready" && uri ? (
          <Image source={{ uri }} style={styles.image} resizeMode="contain" accessibilityLabel="Snap photo" />
        ) : null}
        {(phase === "expired" || phase === "failed") && error ? (
          <Text style={styles.err} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Text style={styles.hint}>
          Snaps are ephemeral. Screenshots may still be possible on the recipient's device.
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

import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import type { MobileCallController } from "../lib/webrtc-call";
import { callStateLabel, type CallState } from "../lib/call-state";
import { colors } from "../theme";

type Props = {
  controller: MobileCallController;
  partnerName: string;
};

export function CallOverlay({ controller, partnerName }: Props) {
  const [state, setState] = useState<CallState>(controller.getState());
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => controller.onState(setState), [controller]);

  useEffect(() => {
    if (state !== "CONNECTED") {
      setSeconds(0);
      return;
    }
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  const terminal =
    state === "ENDED" ||
    state === "REJECTED" ||
    state === "MISSED" ||
    state === "CANCELLED" ||
    state === "FAILED";

  if (state === "IDLE") return null;

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen">
      <View style={styles.root} accessibilityViewIsModal>
        <Text style={styles.partner} accessibilityRole="header">
          {partnerName}
        </Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {callStateLabel(state)}
          {state === "CONNECTED" ? ` · ${mm}:${ss}` : ""}
        </Text>
        {terminal ? (
          <Pressable
            style={styles.btn}
            onPress={() => controller.dispose()}
            accessibilityRole="button"
            accessibilityLabel="Dismiss call status"
          >
            <Text style={styles.btnText}>Dismiss</Text>
          </Pressable>
        ) : state === "INCOMING_RINGING" ? (
          <View style={styles.row}>
            <Pressable
              style={[styles.btn, styles.accept]}
              onPress={() => void controller.accept()}
              accessibilityRole="button"
              accessibilityLabel="Accept call"
            >
              <Text style={styles.btnText}>Accept</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, styles.danger]}
              onPress={() => void controller.reject()}
              accessibilityRole="button"
              accessibilityLabel="Decline call"
            >
              <Text style={styles.btnText}>Decline</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.row}>
            <Pressable
              style={styles.btn}
              onPress={() => {
                const next = !muted;
                setMuted(next);
                controller.setMuted(next);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: muted }}
              accessibilityLabel={muted ? "Unmute microphone" : "Mute microphone"}
            >
              <Text style={styles.btnText}>{muted ? "Unmute" : "Mute"}</Text>
            </Pressable>
            <Pressable
              style={styles.btn}
              onPress={() => {
                const next = !cameraOn;
                setCameraOn(next);
                controller.setCameraEnabled(next);
              }}
              accessibilityRole="button"
              accessibilityLabel={cameraOn ? "Turn camera off" : "Turn camera on"}
            >
              <Text style={styles.btnText}>{cameraOn ? "Cam off" : "Cam on"}</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, styles.danger]}
              onPress={() => void controller.end()}
              accessibilityRole="button"
              accessibilityLabel="End call"
            >
              <Text style={styles.btnText}>End</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0a0d12",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  partner: { color: colors.ink, fontSize: 28, fontWeight: "700" },
  status: { color: colors.muted, fontSize: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" },
  btn: {
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    minHeight: 48,
    minWidth: 96,
    alignItems: "center",
  },
  accept: { backgroundColor: "rgba(62,207,142,0.35)" },
  danger: { backgroundColor: "rgba(220,80,80,0.4)" },
  btnText: { color: colors.ink, fontWeight: "700" },
});

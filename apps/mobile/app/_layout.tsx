import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { AppState, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  loadMobileLockConfig,
  saveMobileLockConfig,
  verifyMobileUnlockPin,
} from "../lib/privacy-lock";

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { message: string | null }
> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { message: error?.message || "Something went wrong" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Quepii root error", error, info.componentStack);
  }

  render() {
    if (this.state.message) {
      return (
        <View style={styles.crash}>
          <Text style={styles.title}>Quepii could not start</Text>
          <Text style={styles.sub}>{this.state.message}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

/**
 * Root layout with background privacy blur gate.
 * Android FLAG_SECURE / iOS snapshot protection require native modules in a later polish pass.
 * Biometrics must use LocalAuthentication / BiometricPrompt — not JS fakes.
 */
export default function RootLayout() {
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener("change", async (state) => {
      const cfg = await loadMobileLockConfig();
      if (!cfg.enabled) return;
      if (state !== "active" && cfg.lockOnBackground) {
        setLocked(true);
      }
    });
    (async () => {
      const cfg = await loadMobileLockConfig();
      if (cfg.enabled) setLocked(true);
    })();
    return () => sub.remove();
  }, []);

  async function unlock() {
    setError(null);
    const ok = await verifyMobileUnlockPin(pin);
    if (!ok) {
      setError("Unlock failed");
      return;
    }
    const cfg = await loadMobileLockConfig();
    cfg.lastUnlockAt = Date.now();
    await saveMobileLockConfig(cfg);
    setPin("");
    setLocked(false);
  }

  return (
    <SafeAreaProvider>
      <RootErrorBoundary>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: "#0f1419" },
            headerTintColor: "#f2efe8",
            contentStyle: { backgroundColor: "#0f1419" },
          }}
        />
        <Modal visible={locked} animationType="fade" transparent>
          <View style={styles.lock}>
            <Text style={styles.title}>Quepii locked</Text>
            <Text style={styles.sub}>
              Enter your local unlock PIN. App lock does not end your account session.
            </Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              value={pin}
              onChangeText={setPin}
              placeholder="PIN"
              placeholderTextColor="#8a8680"
            />
            <Pressable style={styles.btn} onPress={unlock}>
              <Text style={styles.btnText}>Unlock</Text>
            </Pressable>
            {error ? <Text style={styles.err}>{error}</Text> : null}
          </View>
        </Modal>
      </RootErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  crash: {
    flex: 1,
    backgroundColor: "#0f1419",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  lock: {
    flex: 1,
    backgroundColor: "rgba(8,10,14,0.94)",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  title: { color: "#f2efe8", fontSize: 22, fontWeight: "700" },
  sub: { color: "#a8a49c", marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#2a313a",
    borderRadius: 10,
    padding: 12,
    color: "#f2efe8",
  },
  btn: {
    backgroundColor: "#c45c26",
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  err: { color: "#e35d6a" },
});

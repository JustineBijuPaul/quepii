import {
  Component,
  useEffect,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { AppState, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack as ExpoStack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Linking from "expo-linking";

const Stack = ExpoStack as unknown as ComponentType<{
  screenOptions?: Record<string, unknown>;
  children?: ReactNode;
}> & { Screen: ComponentType<{ options?: Record<string, unknown> }> };
import {
  loadMobileLockConfig,
  saveMobileLockConfig,
  verifyMobileUnlockPin,
} from "../lib/privacy-lock";
import { parseSafeDeepLink } from "../lib/deep-links";
import { onUnauthorized, setPendingInviteToken, getAccessToken } from "../src/lib/session";
import { runOutboxFlush } from "../src/lib/outbox-controller";
import { colors } from "../src/theme";

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { message: string | null }
> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { message: error?.message || "Something went wrong" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Quepii root error", error?.name, info.componentStack);
  }

  render() {
    if (this.state.message) {
      return (
        <View style={styles.crash}>
          <Text style={styles.title}>Quepii could not start</Text>
          <Text style={styles.sub}>Something went wrong. Restart the app and try again.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function DeepLinkAndSessionBridge() {
  const router = useRouter();

  useEffect(() => {
    onUnauthorized(() => {
      router.replace("/auth");
    });
  }, [router]);

  useEffect(() => {
    async function handleUrl(url: string | null) {
      if (!url) return;
      const parsed = parseSafeDeepLink(url);
      if (!parsed.ok || parsed.kind !== "connect") return;
      if (parsed.token) await setPendingInviteToken(parsed.token);
      const authed = await getAccessToken();
      if (!authed) {
        router.replace("/auth");
        return;
      }
      router.replace(
        (parsed.token
          ? `/connect?token=${encodeURIComponent(parsed.token)}`
          : "/connect") as never,
      );
    }

    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener("url", (e) => {
      void handleUrl(e.url);
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void runOutboxFlush();
    });
    return () => sub.remove();
  }, []);

  return null;
}

/**
 * Root layout with background privacy blur gate + deep-link bridge.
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
        <DeepLinkAndSessionBridge />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.ink,
            contentStyle: { backgroundColor: colors.bg },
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
              accessibilityLabel="Unlock PIN"
            />
            <Pressable style={styles.btn} onPress={unlock} accessibilityRole="button">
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
    backgroundColor: colors.bg,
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
  title: { color: colors.ink, fontSize: 22, fontWeight: "700" },
  sub: { color: colors.muted, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#2a313a",
    borderRadius: 10,
    padding: 12,
    color: colors.ink,
  },
  btn: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
  },
  btnText: { color: colors.accentInk, fontWeight: "700" },
  err: { color: colors.danger },
});

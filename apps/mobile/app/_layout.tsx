import "react-native-get-random-values";
import {
  Component,
  useEffect,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from "react";
import {
  AppState,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack as ExpoStack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { loadMobileLockConfig } from "../lib/privacy-lock";
import { parseSafeDeepLink } from "../lib/deep-links";
import { onUnauthorized, setPendingInviteToken, getAccessToken } from "../src/lib/session";
import { runOutboxFlush } from "../src/lib/outbox-controller";
import {
  biometricAvailable,
  getLockState,
  onLockState,
  requireLockIfConfigured,
  tryUnlockWithBiometrics,
  tryUnlockWithPin,
  type LockState,
} from "../src/lib/app-lock";
import {
  isInactivityExpired,
  shouldLockOnBackground,
} from "../src/lib/app-lock-logic";
import { activateShield, deactivateShield } from "../src/lib/privacy-shield";
import { PrivacyShieldOverlay } from "../src/components/PrivacyShieldOverlay";
import {
  configureNotificationHandler,
  routeForNotificationData,
} from "../src/lib/notifications";
import { colors } from "../src/theme";

const Stack = ExpoStack as unknown as ComponentType<{
  screenOptions?: Record<string, unknown>;
  children?: ReactNode;
}> & { Screen: ComponentType<{ options?: Record<string, unknown> }> };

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
      if (!parsed.ok) return;
      if (parsed.kind === "password_forgot") {
        router.replace("/auth?mode=forgot" as never);
        return;
      }
      if (parsed.kind === "password_reset") {
        const q = parsed.token
          ? `?mode=reset&token=${encodeURIComponent(parsed.token)}`
          : "?mode=reset";
        router.replace(`/auth${q}` as never);
        return;
      }
      if (parsed.kind !== "connect") return;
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
    void configureNotificationHandler();
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown>;
      const route = routeForNotificationData(data);
      if (route) router.push(route as never);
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

function LockAndShieldGate({ children }: { children: ReactNode }) {
  const [lockState, setLockState] = useState<LockState>(getLockState());
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);

  useEffect(() => onLockState(setLockState), []);

  useEffect(() => {
    void biometricAvailable().then(setBioAvailable);
    (async () => {
      const cfg = await loadMobileLockConfig();
      if (cfg.enabled) await requireLockIfConfigured();
    })();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", async (state) => {
      const cfg = await loadMobileLockConfig();
      if (state !== "active") {
        activateShield();
        if (shouldLockOnBackground(cfg)) {
          await requireLockIfConfigured();
        }
        return;
      }
      // Foreground: keep shield until unlock succeeds
      if (getLockState() === "UNLOCKED" || getLockState() === "AUTHENTICATED") {
        deactivateShield();
      }
      if (isInactivityExpired(cfg)) {
        await requireLockIfConfigured();
      }
      void runOutboxFlush();
    });
    return () => sub.remove();
  }, []);

  async function unlockPin() {
    setError(null);
    const ok = await tryUnlockWithPin(pin);
    if (!ok) {
      setError("Unlock failed");
      return;
    }
    setPin("");
    deactivateShield();
  }

  async function unlockBio() {
    setError(null);
    const ok = await tryUnlockWithBiometrics();
    if (!ok) {
      setError("Biometric unlock cancelled or failed");
      return;
    }
    deactivateShield();
  }

  const locked =
    lockState === "LOCK_REQUIRED" ||
    lockState === "AUTHENTICATING" ||
    lockState === "AUTH_FAILED" ||
    lockState === "AUTH_CANCELLED";

  return (
    <>
      {children}
      <PrivacyShieldOverlay />
      <Modal visible={locked} animationType="fade" transparent>
        <View style={styles.lock}>
          <Text style={styles.title} accessibilityRole="header">
            Quepii locked
          </Text>
          <Text style={styles.sub}>
            Authenticate to continue. App lock does not end your account session.
          </Text>
          {bioAvailable ? (
            <Pressable style={styles.btn} onPress={() => void unlockBio()} accessibilityRole="button">
              <Text style={styles.btnText}>Unlock with biometrics</Text>
            </Pressable>
          ) : null}
          <TextInput
            style={styles.input}
            secureTextEntry
            value={pin}
            onChangeText={setPin}
            placeholder="PIN"
            placeholderTextColor="#8a8680"
            accessibilityLabel="Unlock PIN"
            keyboardType="number-pad"
          />
          <Pressable style={styles.btn} onPress={() => void unlockPin()} accessibilityRole="button">
            <Text style={styles.btnText}>Unlock with PIN</Text>
          </Pressable>
          {error ? (
            <Text style={styles.err} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <RootErrorBoundary>
        <StatusBar style="light" />
        <DeepLinkAndSessionBridge />
        <LockAndShieldGate>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.bg },
              headerTintColor: colors.ink,
              contentStyle: { backgroundColor: colors.bg },
            }}
          />
        </LockAndShieldGate>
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
    backgroundColor: "rgba(8,10,14,0.98)",
    justifyContent: "center",
    padding: 24,
    gap: 12,
    zIndex: 9999,
  },
  title: { color: colors.ink, fontSize: 22, fontWeight: "700" },
  sub: { color: colors.muted, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#2a313a",
    borderRadius: 10,
    padding: 12,
    color: colors.ink,
    minHeight: 48,
  },
  btn: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    minHeight: 48,
    justifyContent: "center",
  },
  btnText: { color: colors.accentInk, fontWeight: "700" },
  err: { color: colors.danger },
});

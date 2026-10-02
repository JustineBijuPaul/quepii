import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import { Screen } from "../src/components/Screen";
import { api } from "../src/lib/api";
import {
  biometricAvailable,
  persistLockSettings,
  setScreenshotProtection,
  syncLockConfigFromServer,
} from "../src/lib/app-lock";
import {
  getLocalPushEnabled,
  registerPushAfterAuth,
  setLocalPushEnabled,
} from "../src/lib/notifications";
import { clearLocalClientState, getAccessToken } from "../src/lib/session";
import { hasMobileUnlockPin, setMobileUnlockPin } from "../lib/privacy-lock";
import { loadMobileLockConfig } from "../lib/privacy-lock";
import { userFacingMessage } from "../src/lib/user-facing-error";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { colors } from "../src/theme";

/**
 * Modules 55–57 — Notification prefs, app lock / biometrics, privacy shield / screenshot protection.
 */
export default function SettingsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [lockEnabled, setLockEnabled] = useState(false);
  const [lockBackground, setLockBackground] = useState(true);
  const [screenshotProt, setScreenshotProt] = useState(true);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [privacyMode, setPrivacyMode] = useState<"full" | "generic" | "hidden">("generic");
  const [pin, setPin] = useState("");
  const [hasPin, setHasPin] = useState(false);
  const [bioOk, setBioOk] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!(await getAccessToken())) {
        router.replace("/auth");
        return;
      }
      try {
        await syncLockConfigFromServer();
        const cfg = await loadMobileLockConfig();
        setLockEnabled(cfg.enabled);
        setLockBackground(cfg.lockOnBackground);
        setHasPin(await hasMobileUnlockPin());
        setBioOk(await biometricAvailable());
        setPushEnabled(await getLocalPushEnabled());
        try {
          const sec = await api.getSecuritySettings();
          setScreenshotProt(sec.screenshot_protection);
          await setScreenshotProtection(sec.screenshot_protection);
        } catch {
          /* optional */
        }
        try {
          const prefs = await api.getNotificationPreferences();
          if (prefs.privacy_mode === "full" || prefs.privacy_mode === "hidden") {
            setPrivacyMode(prefs.privacy_mode);
          } else {
            setPrivacyMode("generic");
          }
        } catch {
          /* optional */
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  async function savePin() {
    setBusy(true);
    setError(null);
    try {
      await setMobileUnlockPin(pin);
      setHasPin(true);
      setPin("");
      setStatus("PIN saved securely on this device.");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't save PIN."));
    } finally {
      setBusy(false);
    }
  }

  async function toggleLock(value: boolean) {
    if (value && !(await hasMobileUnlockPin()) && !(await biometricAvailable())) {
      setError("Set a PIN or enable device biometrics before turning on App Lock.");
      return;
    }
    setLockEnabled(value);
    await persistLockSettings({ enabled: value, lockOnBackground: lockBackground });
  }

  async function toggleScreenshot(value: boolean) {
    setScreenshotProt(value);
    await setScreenshotProtection(value);
    try {
      await api.patchSecuritySettings({ screenshot_protection: value });
    } catch {
      /* local still applied */
    }
  }

  async function togglePush(value: boolean) {
    setPushEnabled(value);
    await setLocalPushEnabled(value);
    if (value) {
      const res = await registerPushAfterAuth();
      setStatus(res.ok ? "Notifications enabled." : "Notifications permission not granted.");
    } else {
      await api.revokePushDevice().catch(() => undefined);
      setStatus("Notifications disabled on this device.");
    }
  }

  async function setMode(mode: "full" | "generic" | "hidden") {
    setPrivacyMode(mode);
    try {
      await api.patchNotificationPreferences({ privacy_mode: mode });
      setStatus(
        mode === "hidden"
          ? "Push previews hidden."
          : mode === "generic"
            ? "Generic notification previews."
            : "Notification alerts on (still no message text in push).",
      );
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't update notification privacy."));
    }
  }

  async function logout() {
    try {
      await api.logout();
    } catch {
      /* still wipe local state */
    }
    await clearLocalClientState();
    router.replace("/auth");
  }

  if (loading) {
    return (
      <Screen>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Settings" }} />
      <ScrollView contentContainerStyle={styles.pad}>
        <Text style={styles.h1}>Privacy & security</Text>
        {error ? (
          <AsyncStateBanner state="failed" title="Couldn't update" description={error} />
        ) : null}
        {status ? <Text style={styles.status}>{status}</Text> : null}

        <Text style={styles.section}>Profile</Text>
        <Pressable
          style={styles.cta}
          onPress={() => router.push("/edit-profile")}
          accessibilityRole="button"
          accessibilityLabel="Edit profile and avatar"
        >
          <Text style={styles.ctaText}>Edit profile & avatar</Text>
        </Pressable>
        <Text style={styles.hint}>
          Display name and encrypted avatar are visible to your partner only.
        </Text>

        <Text style={styles.section}>App Lock</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Require unlock</Text>
          <Switch value={lockEnabled} onValueChange={(v) => void toggleLock(v)} />
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Lock when backgrounded</Text>
          <Switch
            value={lockBackground}
            onValueChange={(v) => {
              setLockBackground(v);
              void persistLockSettings({ lockOnBackground: v, enabled: lockEnabled });
            }}
          />
        </View>
        <Text style={styles.hint}>
          {bioOk
            ? "Biometrics available on this device."
            : "Biometrics unavailable — use a PIN."}
          {hasPin ? " PIN is set." : " No PIN yet."}
        </Text>
        <TextInput
          style={styles.input}
          secureTextEntry
          placeholder="Set / change PIN (4–32)"
          placeholderTextColor={colors.muted}
          value={pin}
          onChangeText={setPin}
          accessibilityLabel="App lock PIN"
        />
        <Pressable style={styles.cta} onPress={() => void savePin()} disabled={busy}>
          <Text style={styles.ctaText}>Save PIN</Text>
        </Pressable>

        <Text style={styles.section}>Privacy shield</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Block screenshots (where supported)</Text>
          <Switch value={screenshotProt} onValueChange={(v) => void toggleScreenshot(v)} />
        </View>
        <Text style={styles.hint}>
          Backgrounding always shows a privacy cover. Screenshot blocking uses platform APIs and
          is not a guarantee against all capture methods.
        </Text>

        <Text style={styles.section}>Notifications</Text>
        <View style={styles.row}>
          <Text style={styles.label}>Enable push</Text>
          <Switch value={pushEnabled} onValueChange={(v) => void togglePush(v)} />
        </View>
        <Text style={styles.hint}>Push payloads never include message text.</Text>
        <View style={styles.modes}>
          {(["generic", "full", "hidden"] as const).map((m) => (
            <Pressable
              key={m}
              style={[styles.mode, privacyMode === m && styles.modeOn]}
              onPress={() => void setMode(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: privacyMode === m }}
            >
              <Text style={styles.modeText}>{m}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.section}>Devices</Text>
        <Pressable
          style={styles.cta}
          onPress={() => router.push("/devices")}
          accessibilityRole="button"
          accessibilityLabel="Manage signed-in devices"
        >
          <Text style={styles.ctaText}>Manage devices</Text>
        </Pressable>
        <Text style={styles.hint}>See which devices are signed in and revoke access remotely.</Text>

        <Pressable style={[styles.cta, { marginTop: 28 }]} onPress={() => router.push("/chat")}>
          <Text style={styles.ctaText}>Back to chat</Text>
        </Pressable>
        <Pressable style={styles.ghost} onPress={() => void logout()}>
          <Text style={[styles.modeText, { color: colors.danger }]}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 20, gap: 10, paddingBottom: 40 },
  h1: { color: colors.ink, fontSize: 24, fontWeight: "700", marginBottom: 8 },
  section: { color: colors.accent, fontWeight: "700", marginTop: 16, fontSize: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
  },
  label: { color: colors.ink, flex: 1, paddingRight: 12 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: "center",
  },
  ctaText: { color: colors.accentInk, fontWeight: "700" },
  ghost: { alignItems: "center", padding: 14, marginTop: 8 },
  modes: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  mode: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  modeOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  modeText: { color: colors.ink, fontWeight: "600", textTransform: "capitalize" },
  status: { color: colors.accent, fontSize: 13 },
});

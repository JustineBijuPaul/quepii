import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Screen } from "../src/components/Screen";
import { Stack, useRouter } from "expo-router";
import { bareApi } from "../src/lib/api";
import {
  bindDeviceId,
  deviceDisplayName,
  devicePlatform,
  loadOrCreateDeviceKeys,
  resetMessagingProtocol,
} from "../src/lib/keystore";
import {
  getPendingInviteToken,
  setProfileOnboardingDone,
  setSession,
} from "../src/lib/session";
import { userFacingMessage } from "../src/lib/user-facing-error";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { colors } from "../src/theme";
import { hrefForBoot, resolveBootRoute } from "../src/lib/bootstrap";
import { registerPushAfterAuth } from "../src/lib/notifications";

/**
 * Module 48 — Registration / login with durable device keys + secure tokens.
 */
export default function AuthScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    if (loading) return;
    setError(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 12) {
      setError("Password must be at least 12 characters.");
      return;
    }
    if (mode === "register" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const client = bareApi();
      if (mode === "register") {
        await client.register({
          email: trimmedEmail,
          password,
          display_name: displayName.trim() || undefined,
        });
        if (displayName.trim()) await setProfileOnboardingDone(true);
      }

      // Reuse device keys on login — never regenerate identity on every submit.
      const keys = await loadOrCreateDeviceKeys();
      await resetMessagingProtocol();
      const result = await client.login({
        email: trimmedEmail,
        password,
        device: {
          platform: devicePlatform(),
          device_name: deviceDisplayName(),
          ...keys.publicDevicePayload,
        },
      });
      await bindDeviceId(result.device.id);
      await setSession(result.session.access_token, result.session.refresh_token);
      void registerPushAfterAuth();

      const pending = await getPendingInviteToken();
      if (pending) {
        router.replace(`/connect?token=${encodeURIComponent(pending)}` as never);
        return;
      }
      const boot = await resolveBootRoute();
      if (boot.phase === "AUTHENTICATED") {
        router.replace(hrefForBoot(boot.route) as never);
      } else {
        router.replace("/connect");
      }
    } catch (err) {
      setError(userFacingMessage(err, "Authentication failed. Check your details and try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen style={styles.safe}>
      <Stack.Screen options={{ title: mode === "register" ? "Create account" : "Sign in" }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.brand}>Quepii</Text>
          <Text style={styles.lead}>
            {mode === "register"
              ? "Create your private space for two."
              : "Welcome back. Your keys stay on this device."}
          </Text>
          {mode === "register" ? (
            <TextInput
              style={styles.input}
              placeholder="Display name"
              placeholderTextColor={colors.muted}
              value={displayName}
              onChangeText={setDisplayName}
              accessibilityLabel="Display name"
              autoComplete="name"
            />
          ) : null}
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            accessibilityLabel="Email"
            autoComplete="email"
          />
          <TextInput
            style={styles.input}
            placeholder="Password (12+ characters)"
            placeholderTextColor={colors.muted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            accessibilityLabel="Password"
            autoComplete={mode === "register" ? "password-new" : "password"}
          />
          {mode === "register" ? (
            <TextInput
              style={styles.input}
              placeholder="Confirm password"
              placeholderTextColor={colors.muted}
              secureTextEntry
              value={confirm}
              onChangeText={setConfirm}
              accessibilityLabel="Confirm password"
            />
          ) : null}
          {error ? (
            <AsyncStateBanner state="failed" title="Couldn't continue" description={error} />
          ) : null}
          <Pressable
            style={[styles.cta, loading && styles.ctaDisabled]}
            onPress={onSubmit}
            disabled={loading}
            accessibilityRole="button"
            accessibilityState={{ busy: loading, disabled: loading }}
          >
            {loading ? (
              <ActivityIndicator color={colors.accentInk} />
            ) : (
              <Text style={styles.ctaText}>
                {mode === "register" ? "Create account" : "Sign in"}
              </Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => {
              setMode(mode === "register" ? "login" : "register");
              setError(null);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.switch}>
              {mode === "register"
                ? "Already have an account? Sign in"
                : "Need an account? Register"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  form: { padding: 24, gap: 12 },
  brand: { color: colors.ink, fontSize: 32, fontWeight: "700", marginBottom: 4 },
  lead: { color: colors.muted, marginBottom: 8, lineHeight: 22 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.ink,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
  },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
    minHeight: 48,
    justifyContent: "center",
  },
  ctaDisabled: { opacity: 0.7 },
  ctaText: { color: colors.accentInk, fontWeight: "700", fontSize: 16 },
  switch: { color: colors.muted, textAlign: "center", marginTop: 8 },
});

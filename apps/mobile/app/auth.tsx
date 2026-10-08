import { useEffect, useState } from "react";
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
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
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

type Mode = "login" | "register" | "forgot" | "reset";

const GENERIC_RESET =
  "If an account matches the information provided, recovery instructions will be sent.";

/**
 * Module 48 — Registration / login with durable device keys + secure tokens.
 * Module 72 — Password recovery (account password ≠ E2EE key recovery).
 */
export default function AuthScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; token?: string }>();
  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (params.mode === "forgot") setMode("forgot");
    if (params.mode === "reset" || params.token) {
      setMode("reset");
      if (typeof params.token === "string") setResetToken(params.token);
    }
  }, [params.mode, params.token]);

  async function onSubmit() {
    if (loading) return;
    setError(null);
    setInfo(null);
    const trimmedEmail = email.trim().toLowerCase();

    if (mode === "forgot") {
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        setError("Enter a valid email address.");
        return;
      }
      setLoading(true);
      try {
        const result = await bareApi().requestPasswordReset(trimmedEmail);
        setInfo(result.message || GENERIC_RESET);
        if (result.debug_token) {
          setResetToken(result.debug_token);
          setMode("reset");
          setInfo(
            `${GENERIC_RESET}\n\nDev: continue with the reset form (token received).`,
          );
        }
      } catch (err) {
        setError(userFacingMessage(err, "Unable to start recovery. Try again."));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === "reset") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirm) {
        setError("Passwords do not match.");
        return;
      }
      if (!resetToken || resetToken.length < 32) {
        setError("Reset link is invalid or incomplete.");
        return;
      }
      setLoading(true);
      try {
        const result = await bareApi().confirmPasswordReset(resetToken, password);
        setInfo(
          `Password updated. All sessions were signed out.\n\n${result.e2ee_note}`,
        );
        setMode("login");
        setPassword("");
        setConfirm("");
        setResetToken("");
      } catch (err) {
        setError(userFacingMessage(err, "Reset link is invalid or expired."));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (mode === "register" && confirm && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const client = bareApi();
      let alreadyExists = false;
      if (mode === "register") {
        try {
          await client.register({
            email: trimmedEmail,
            password,
            display_name: displayName.trim() || undefined,
          });
          if (displayName.trim()) await setProfileOnboardingDone(true);
        } catch (err) {
          const e = err as { status?: number; code?: string };
          if (e.status !== 409 && e.code !== "CONFLICT") throw err;
          alreadyExists = true;
        }
      }

      const keys = await loadOrCreateDeviceKeys();
      await resetMessagingProtocol();
      let result;
      try {
        result = await client.login({
          email: trimmedEmail,
          password,
          device: {
            platform: devicePlatform(),
            device_name: deviceDisplayName(),
            ...keys.publicDevicePayload,
          },
        });
      } catch (err) {
        if (alreadyExists) {
          setMode("login");
          setError(
            "This email already has an account, and that password didn't match. Sign in, or reset your password.",
          );
          return;
        }
        throw err;
      }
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

  const title =
    mode === "register"
      ? "Create account"
      : mode === "forgot"
        ? "Reset password"
        : mode === "reset"
          ? "New password"
          : "Sign in";

  return (
    <Screen style={styles.safe}>
      <Stack.Screen options={{ title }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.brand}>Quepii</Text>
          <Text style={styles.lead}>
            {mode === "register"
              ? "Create your private space for two."
              : mode === "forgot"
                ? "We will send a recovery link if an account matches."
                : mode === "reset"
                  ? "Choose a new password. This does not recover encryption keys."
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
          {(mode === "login" || mode === "register" || mode === "forgot") && (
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
          )}
          {(mode === "login" || mode === "register" || mode === "reset") && (
            <TextInput
              style={styles.input}
              placeholder={mode === "reset" ? "New password (8+)" : "Password (8+ characters)"}
              placeholderTextColor={colors.muted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              accessibilityLabel="Password"
              autoComplete={mode === "login" ? "password" : "password-new"}
            />
          )}
          {mode === "reset" && (
            <TextInput
              style={styles.input}
              placeholder="Confirm password"
              placeholderTextColor={colors.muted}
              secureTextEntry
              value={confirm}
              onChangeText={setConfirm}
              accessibilityLabel="Confirm password"
            />
          )}
          {mode === "register" ? (
            <Text style={styles.lead}>After signup you’ll get an invite link for your partner.</Text>
          ) : null}
          {info ? (
            <View>
              <Text style={styles.info}>{info}</Text>
            </View>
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
                {mode === "register"
                  ? "Create account"
                  : mode === "forgot"
                    ? "Send recovery link"
                    : mode === "reset"
                      ? "Update password"
                      : "Sign in"}
              </Text>
            )}
          </Pressable>
          {mode === "login" ? (
            <Pressable
              onPress={() => {
                setMode("forgot");
                setError(null);
                setInfo(null);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.switch}>Forgot password?</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              setMode(mode === "register" ? "login" : "register");
              setError(null);
              setInfo(null);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.switch}>
              {mode === "register"
                ? "Already have an account? Sign in"
                : mode === "login"
                  ? "Need an account? Register"
                  : "Back to sign in"}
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
  info: { color: colors.ink, lineHeight: 22 },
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

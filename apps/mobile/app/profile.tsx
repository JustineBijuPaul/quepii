import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Screen } from "../src/components/Screen";
import { Stack, useRouter } from "expo-router";
import { api } from "../src/lib/api";
import { getAccessToken, setProfileOnboardingDone } from "../src/lib/session";
import { userFacingMessage } from "../src/lib/user-facing-error";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { colors } from "../src/theme";

/**
 * Module 48 — Profile onboarding after auth when display name is missing.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    (async () => {
      if (!(await getAccessToken())) {
        router.replace("/auth");
        return;
      }
      try {
        const me = await api.me();
        if (me.display_name?.trim()) {
          await setProfileOnboardingDone(true);
          router.replace("/connect");
          return;
        }
        setName(me.display_name ?? "");
      } catch {
        /* stay on form */
      } finally {
        setBooting(false);
      }
    })();
  }, [router]);

  async function save() {
    if (loading) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Choose a display name your partner will recognize.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api.updateMe({ display_name: trimmed });
      await setProfileOnboardingDone(true);
      router.replace("/connect");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't save your profile."));
    } finally {
      setLoading(false);
    }
  }

  if (booting) {
    return (
      <Screen style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen style={styles.safe}>
      <Stack.Screen options={{ title: "Your profile", headerBackVisible: false }} />
      <View style={styles.form}>
        <Text style={styles.title}>What should your partner call you?</Text>
        <Text style={styles.lead}>
          This name is visible only to your partner. You can change it later.
        </Text>
        <TextInput
          style={styles.input}
          placeholder="Display name"
          placeholderTextColor={colors.muted}
          value={name}
          onChangeText={setName}
          accessibilityLabel="Display name"
          autoFocus
        />
        {error ? (
          <AsyncStateBanner state="failed" title="Couldn't save" description={error} />
        ) : null}
        <Pressable
          style={styles.cta}
          onPress={save}
          disabled={loading}
          accessibilityRole="button"
          accessibilityState={{ busy: loading }}
        >
          {loading ? (
            <ActivityIndicator color={colors.accentInk} />
          ) : (
            <Text style={styles.ctaText}>Continue</Text>
          )}
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  form: { padding: 24, gap: 12 },
  title: { color: colors.ink, fontSize: 24, fontWeight: "700" },
  lead: { color: colors.muted, lineHeight: 22, marginBottom: 8 },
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
  ctaText: { color: colors.accentInk, fontWeight: "700", fontSize: 16 },
});

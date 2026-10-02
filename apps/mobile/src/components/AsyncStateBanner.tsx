import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import type { AsyncUiState } from "../lib/user-facing-error";
import { colors } from "../theme";

type Props = {
  state: AsyncUiState;
  title?: string;
  description?: string;
  onRetry?: () => void;
};

const DEFAULTS: Partial<Record<AsyncUiState, { title: string; description: string }>> = {
  loading: { title: "Loading", description: "Just a moment…" },
  empty: {
    title: "No messages yet",
    description: "Say hello — messages are end-to-end encrypted.",
  },
  offline: {
    title: "You're offline",
    description: "Messages will be sent when you're back online.",
  },
  failed: {
    title: "Something went wrong",
    description: "Your data is safe. Try again when you're ready.",
  },
  retrying: { title: "Retrying", description: "Hang tight…" },
  unauthorized: {
    title: "Session expired",
    description: "Sign in again to continue.",
  },
  server_error: {
    title: "Quepii is unavailable",
    description: "Try again in a moment.",
  },
  rate_limited: {
    title: "Slow down",
    description: "Wait a moment, then try again.",
  },
};

export function AsyncStateBanner({ state, title, description, onRetry }: Props) {
  if (state === "idle" || state === "success") return null;
  const defaults = DEFAULTS[state];
  return (
    <View
      style={styles.box}
      accessibilityRole="alert"
      accessibilityLiveRegion={state === "loading" ? "polite" : "assertive"}
    >
      {state === "loading" || state === "retrying" ? (
        <ActivityIndicator color={colors.accent} style={{ marginBottom: 8 }} />
      ) : null}
      <Text style={styles.title}>{title ?? defaults?.title ?? "Status"}</Text>
      <Text style={styles.desc}>{description ?? defaults?.description ?? ""}</Text>
      {onRetry &&
      (state === "failed" ||
        state === "offline" ||
        state === "server_error" ||
        state === "rate_limited") ? (
        <Pressable
          style={styles.retry}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Try again"
        >
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { color: colors.ink, fontWeight: "700", fontSize: 16 },
  desc: { color: colors.muted, marginTop: 4, fontSize: 14, lineHeight: 20 },
  retry: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  retryText: { color: colors.accentInk, fontWeight: "700" },
});

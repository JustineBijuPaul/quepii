import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Screen } from "../src/components/Screen";
import { Redirect } from "expo-router";
import { hrefForBoot, resolveBootRoute, type BootState } from "../src/lib/bootstrap";
import { colors } from "../src/theme";

/**
 * Module 48 — Startup gate. Never flash login before session restore completes.
 */
export default function BootScreen() {
  const [boot, setBoot] = useState<BootState>({ phase: "BOOTING" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBoot({ phase: "RESTORING_SESSION" });
      const next = await resolveBootRoute();
      if (!cancelled) setBoot(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (boot.phase === "BOOTING" || boot.phase === "RESTORING_SESSION") {
    return (
      <Screen style={styles.safe}>
        <View style={styles.center} accessibilityLabel="Restoring your session">
          <View style={styles.mark} />
          <Text style={styles.brand}>Quepii</Text>
          <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
          <Text style={styles.sub}>Restoring your private space…</Text>
        </View>
      </Screen>
    );
  }

  if (boot.phase === "UNAUTHENTICATED") {
    return <Redirect href="/auth" />;
  }

  return <Redirect href={hrefForBoot(boot.route) as never} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28 },
  mark: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.accent,
    marginBottom: 12,
  },
  brand: { color: colors.ink, fontSize: 40, fontWeight: "700", letterSpacing: -1 },
  sub: { color: colors.muted, marginTop: 12, fontSize: 15 },
});

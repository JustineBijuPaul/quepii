import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * Quepii mobile entry — privacy-first couples messaging.
 * Crypto private keys stay in expo-secure-store / platform keystore (DEVICE_MODEL).
 */
export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.hero}>
        <View style={styles.mark} />
        <Text style={styles.brand}>Quepii</Text>
        <Text style={styles.tagline}>
          A private space for two. End-to-end encrypted — your conversation stays on your devices.
        </Text>
        <Link href="/auth" asChild>
          <Pressable style={styles.cta} accessibilityRole="button">
            <Text style={styles.ctaText}>Get started</Text>
          </Pressable>
        </Link>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0f1419" },
  hero: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 16,
  },
  mark: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: "#3ecf8e",
    marginBottom: 8,
  },
  brand: {
    color: "#f2efe8",
    fontSize: 48,
    fontWeight: "700",
    letterSpacing: -1,
  },
  tagline: {
    color: "#a8b0b8",
    fontSize: 17,
    lineHeight: 26,
    maxWidth: 340,
  },
  cta: {
    marginTop: 12,
    alignSelf: "flex-start",
    backgroundColor: "#3ecf8e",
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 999,
  },
  ctaText: {
    color: "#06140d",
    fontWeight: "700",
    fontSize: 16,
  },
});

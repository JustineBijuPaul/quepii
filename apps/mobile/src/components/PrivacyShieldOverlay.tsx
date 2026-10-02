import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { getShieldState, onShieldState, type ShieldState } from "../lib/privacy-shield";
import { colors } from "../theme";

/**
 * Module 57 — Full-screen privacy cover for background / app switcher.
 * Neutral copy only — never partner names or message previews.
 */
export function PrivacyShieldOverlay() {
  const [state, setState] = useState<ShieldState>(getShieldState());

  useEffect(() => onShieldState(setState), []);

  if (state === "NORMAL") return null;

  return (
    <View
      style={styles.overlay}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.mark} />
      <Text style={styles.brand}>Quepii</Text>
      <Text style={styles.sub}>Your private conversation is protected.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
    zIndex: 9998,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  mark: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.accent,
    marginBottom: 16,
  },
  brand: { color: colors.ink, fontSize: 36, fontWeight: "700" },
  sub: { color: colors.muted, marginTop: 10, textAlign: "center", fontSize: 15 },
});

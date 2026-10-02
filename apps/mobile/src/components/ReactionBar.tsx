import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { REACTION_EMOJIS } from "../lib/sticker-assets";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
  onRemove?: () => void;
};

/** Module 53 — Long-press reaction selector. */
export function ReactionBar({ visible, onClose, onSelect, onRemove }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss reactions" />
      <View style={styles.bar} accessibilityRole="menu">
        {REACTION_EMOJIS.map((emoji) => (
          <Pressable
            key={emoji}
            style={styles.btn}
            onPress={() => {
              onSelect(emoji);
              onClose();
            }}
            accessibilityRole="menuitem"
            accessibilityLabel={`React with ${emoji}`}
          >
            <Text style={styles.emoji}>{emoji}</Text>
          </Pressable>
        ))}
        {onRemove ? (
          <Pressable
            style={styles.btn}
            onPress={() => {
              onRemove();
              onClose();
            }}
            accessibilityRole="menuitem"
            accessibilityLabel="Remove reaction"
          >
            <Text style={styles.remove}>✕</Text>
          </Pressable>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.35)" },
  bar: {
    position: "absolute",
    left: 16,
    right: 16,
    top: "40%",
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: colors.bg,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  emoji: { fontSize: 26 },
  remove: { color: colors.muted, fontSize: 18, fontWeight: "700" },
});

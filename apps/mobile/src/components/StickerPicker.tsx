import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api } from "../lib/api";
import { stickerA11yLabel, stickerLabel } from "../lib/sticker-assets";
import { userFacingMessage } from "../lib/user-facing-error";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (stickerKey: string) => void;
};

/**
 * Module 53 — Sticker pack picker (builtin catalog from API).
 */
export function StickerPicker({ visible, onClose, onSelect }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [packs, setPacks] = useState<Array<{ pack_id: string; name: string }>>([]);
  const [activePack, setActivePack] = useState<string | null>(null);
  const [stickers, setStickers] = useState<Array<{ sticker_id: string; sticker_key: string }>>(
    [],
  );

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.listStickerPacks();
        if (cancelled) return;
        setPacks(res.packs);
        const first = res.packs[0]?.pack_id ?? null;
        setActivePack(first);
        if (first) {
          const pack = await api.getStickerPack(first);
          if (!cancelled) setStickers(pack.stickers);
        }
      } catch (err) {
        if (!cancelled) setError(userFacingMessage(err, "Couldn't load stickers."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  async function selectPack(packId: string) {
    setActivePack(packId);
    setLoading(true);
    setError(null);
    try {
      const pack = await api.getStickerPack(packId);
      setStickers(pack.stickers);
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't load that pack."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close stickers" />
      <View style={styles.sheet} accessibilityViewIsModal>
        <Text style={styles.title}>Stickers</Text>
        {packs.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs}>
            {packs.map((p) => (
              <Pressable
                key={p.pack_id}
                style={[styles.tab, activePack === p.pack_id && styles.tabActive]}
                onPress={() => void selectPack(p.pack_id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: activePack === p.pack_id }}
              >
                <Text style={styles.tabText}>{p.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {loading ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} /> : null}
        {error ? <Text style={styles.err}>{error}</Text> : null}
        {!loading && !error && stickers.length === 0 ? (
          <Text style={styles.empty}>No stickers in this pack yet.</Text>
        ) : null}
        <View style={styles.grid}>
          {stickers.map((s) => (
            <Pressable
              key={s.sticker_id}
              style={styles.cell}
              onPress={() => {
                onSelect(s.sticker_key);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel={stickerA11yLabel(s.sticker_key)}
            >
              <Text style={styles.glyph}>{stickerLabel(s.sticker_key)}</Text>
              <Text style={styles.key}>{s.sticker_key}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    paddingBottom: 28,
    maxHeight: "55%",
  },
  title: { color: colors.ink, fontSize: 18, fontWeight: "700", marginBottom: 10 },
  tabs: { marginBottom: 12, maxHeight: 44 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 8,
  },
  tabActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabText: { color: colors.ink, fontWeight: "600", fontSize: 13 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: {
    width: 72,
    height: 80,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: { fontSize: 32 },
  key: { color: colors.muted, fontSize: 10, marginTop: 4 },
  err: { color: colors.danger, marginBottom: 8 },
  empty: { color: colors.muted, marginVertical: 16 },
});

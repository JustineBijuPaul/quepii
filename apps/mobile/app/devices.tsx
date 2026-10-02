import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import type { DevicePublic } from "@quepii/types";
import { Screen } from "../src/components/Screen";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { api } from "../src/lib/api";
import { clearLocalClientState, getAccessToken, getDeviceId } from "../src/lib/session";
import { userFacingMessage } from "../src/lib/user-facing-error";
import { colors } from "../src/theme";

/**
 * Module 58 — Mobile device management.
 * Lists account devices, marks THIS DEVICE, revokes others server-side.
 */
export default function DevicesScreen() {
  const router = useRouter();
  const [devices, setDevices] = useState<DevicePublic[]>([]);
  const [localDeviceId, setLocalDeviceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      if (!(await getAccessToken())) {
        router.replace("/auth");
        return;
      }
      setLocalDeviceId(await getDeviceId());
      const result = await api.listDevices();
      setDevices(result.devices ?? []);
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't load devices."));
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  function confirmRevoke(device: DevicePublic) {
    const isCurrent = device.is_current || device.id === localDeviceId;
    Alert.alert(
      isCurrent ? "Sign out this device?" : "Revoke device?",
      isCurrent
        ? "This ends the session on this phone and returns you to sign-in."
        : `“${device.device_name ?? device.platform}” will lose access immediately.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: isCurrent ? "Sign out" : "Revoke",
          style: "destructive",
          onPress: () => void revoke(device, isCurrent),
        },
      ],
    );
  }

  async function revoke(device: DevicePublic, isCurrent: boolean) {
    setBusyId(device.id);
    setError(null);
    try {
      await api.revokeDevice(device.id);
      if (isCurrent) {
        await clearLocalClientState();
        router.replace("/auth");
        return;
      }
      await load();
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't revoke device."));
    } finally {
      setBusyId(null);
    }
  }

  function formatLastActive(iso: string | null): string {
    if (!iso) return "Unknown";
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return "Unknown";
    const mins = Math.round((Date.now() - t) / 60_000);
    if (mins < 2) return "Just now";
    if (mins < 60) return `${mins} minutes ago`;
    const hours = Math.round(mins / 60);
    if (hours < 48) return `${hours} hours ago`;
    return new Date(t).toLocaleDateString();
  }

  if (loading) {
    return (
      <Screen>
        <Stack.Screen options={{ title: "Devices" }} />
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Devices" }} />
      <ScrollView contentContainerStyle={styles.pad}>
        <Text style={styles.h1}>My devices</Text>
        <Text style={styles.hint}>
          Each installation has its own security state. Revoking ends sessions and stops push on
          that device.
        </Text>
        {error ? (
          <AsyncStateBanner
            state="failed"
            title="Couldn't load devices"
            description={error}
            onRetry={() => void load()}
          />
        ) : null}
        {!error && devices.length === 0 ? (
          <AsyncStateBanner
            state="empty"
            title="No devices"
            description="Sign in again if this looks wrong."
          />
        ) : null}
        {devices.map((d) => {
          const isCurrent = d.is_current || d.id === localDeviceId;
          return (
            <View
              key={d.id}
              style={[styles.card, isCurrent && styles.cardCurrent]}
              accessibilityLabel={`${d.device_name ?? d.platform}${isCurrent ? ", this device" : ""}`}
            >
              <View style={styles.row}>
                <Text style={styles.name}>{d.device_name ?? d.platform}</Text>
                {isCurrent ? <Text style={styles.badge}>THIS DEVICE</Text> : null}
              </View>
              <Text style={styles.meta}>
                {d.platform}
                {d.app_version ? ` · v${d.app_version}` : ""} · {d.status}
              </Text>
              <Text style={styles.meta}>Last active: {formatLastActive(d.last_seen_at)}</Text>
              {d.status === "active" ? (
                <Pressable
                  style={[styles.btn, busyId === d.id && styles.btnDisabled]}
                  disabled={busyId === d.id}
                  onPress={() => confirmRevoke(d)}
                  accessibilityRole="button"
                  accessibilityLabel={isCurrent ? "Sign out this device" : "Revoke device"}
                >
                  <Text style={styles.btnText}>
                    {busyId === d.id ? "Working…" : isCurrent ? "Sign out here" : "Revoke"}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.revoked}>Revoked</Text>
              )}
            </View>
          );
        })}
        <Pressable style={styles.link} onPress={() => router.back()}>
          <Text style={styles.linkText}>Back</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 20, gap: 12, paddingBottom: 40 },
  h1: { color: colors.ink, fontSize: 22, fontWeight: "700" },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  card: {
    backgroundColor: "rgba(0,0,0,0.28)",
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  cardCurrent: { borderWidth: 1, borderColor: colors.accent },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  name: { color: colors.ink, fontSize: 16, fontWeight: "600", flex: 1 },
  badge: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  meta: { color: colors.muted, fontSize: 13 },
  btn: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: "rgba(220,80,80,0.25)",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    minHeight: 44,
    justifyContent: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#ffb4b4", fontWeight: "600" },
  revoked: { marginTop: 8, color: colors.muted, fontSize: 13 },
  link: { marginTop: 8, minHeight: 44, justifyContent: "center" },
  linkText: { color: colors.accent, fontSize: 16 },
});

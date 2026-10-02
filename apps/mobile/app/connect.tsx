import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Screen } from "../src/components/Screen";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import QRCodeSvg from "react-native-qrcode-svg";
const QRCode = QRCodeSvg as unknown as React.ComponentType<{
  value: string;
  size: number;
  backgroundColor?: string;
}>;
import { api } from "../src/lib/api";
import {
  clearLocalClientState,
  getAccessToken,
  setPendingInviteToken,
} from "../src/lib/session";
import { userFacingMessage } from "../src/lib/user-facing-error";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { colors } from "../src/theme";

type ConnState =
  | "loading"
  | "NO_PARTNER"
  | "INVITE_CREATED"
  | "CONNECTED"
  | "ACCEPTING"
  | "ERROR";

/**
 * Module 49 — Couple connection: invite link/QR, redeem, deep-link token, one-partner invariant.
 */
export default function ConnectScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const [state, setState] = useState<ConnState>("loading");
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [redeemToken, setRedeemToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!(await getAccessToken())) {
      router.replace("/auth");
      return;
    }
    try {
      const c = await api.getConnection();
      if ("id" in c && c.id) {
        setPartnerName(c.partner.display_name ?? c.partner.username ?? "Partner");
        setState("CONNECTED");
        await setPendingInviteToken(null);
      } else {
        setState("NO_PARTNER");
      }
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't load connection status."));
      setState("ERROR");
    }
  }, [router]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const t = typeof params.token === "string" ? params.token : undefined;
    if (t) {
      setRedeemToken(t);
      void setPendingInviteToken(t);
    }
  }, [params.token]);

  async function createInvite() {
    setBusy(true);
    setError(null);
    try {
      const invite = await api.createInvite();
      setInviteToken(invite.token);
      setExpiresAt(invite.expires_at);
      setState("INVITE_CREATED");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't create an invite."));
    } finally {
      setBusy(false);
    }
  }

  function inviteUrl(token: string) {
    return `https://quepii.app/connect?token=${encodeURIComponent(token)}`;
  }

  async function shareInvite() {
    if (!inviteToken) return;
    await Share.share({
      message: `Join me on Quepii: ${inviteUrl(inviteToken)}`,
      url: inviteUrl(inviteToken),
    });
  }

  async function copyInvite() {
    if (!inviteToken) return;
    await Clipboard.setStringAsync(inviteUrl(inviteToken));
  }

  async function redeem() {
    if (busy) return;
    setBusy(true);
    setState("ACCEPTING");
    setError(null);
    try {
      let token = redeemToken.trim();
      try {
        const parsed = JSON.parse(token) as { token?: string };
        if (parsed?.token) token = parsed.token;
      } catch {
        /* plain token */
      }
      if (!token) {
        setError("Paste an invite token or open a Quepii connection link.");
        setState("NO_PARTNER");
        return;
      }
      const connection = await api.redeemInvite(token);
      await setPendingInviteToken(null);
      setPartnerName(connection.partner.display_name ?? "Partner");
      setState("CONNECTED");
      router.replace("/chat");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't accept that invite."));
      setState("NO_PARTNER");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await clearLocalClientState();
    router.replace("/auth");
  }

  if (state === "loading") {
    return (
      <Screen style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.muted}>Checking connection…</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen style={styles.safe}>
      <Stack.Screen options={{ title: "Connect partner" }} />
      <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>One partner. Private forever.</Text>
        <Text style={styles.lead}>
          Quepii allows exactly one active partner. Share a short-lived invite, or accept one you
          received.
        </Text>

        {state === "CONNECTED" && partnerName ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Connected</Text>
            <Text style={styles.ink}>
              You're connected with <Text style={styles.strong}>{partnerName}</Text>
            </Text>
            <Pressable
              style={styles.cta}
              onPress={() => router.replace("/chat")}
              accessibilityRole="button"
            >
              <Text style={styles.ctaText}>Open chat</Text>
            </Pressable>
          </View>
        ) : null}

        {error ? (
          <AsyncStateBanner
            state="failed"
            title="Connection issue"
            description={error}
            onRetry={() => void refresh()}
          />
        ) : null}

        {state !== "CONNECTED" ? (
          <>
            <Pressable
              style={styles.cta}
              onPress={createInvite}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Generate invite"
            >
              {busy && state !== "ACCEPTING" ? (
                <ActivityIndicator color={colors.accentInk} />
              ) : (
                <Text style={styles.ctaText}>Generate invite link / QR</Text>
              )}
            </Pressable>

            {inviteToken ? (
              <View style={styles.card}>
                <View style={styles.qrWrap} accessibilityLabel="Invite QR code">
                  <QRCode
                    value={JSON.stringify({
                      v: 1,
                      type: "quepii.connection.invite",
                      token: inviteToken,
                    })}
                    size={180}
                    backgroundColor="#fff"
                  />
                </View>
                <Text style={styles.token} selectable>
                  {inviteUrl(inviteToken)}
                </Text>
                {expiresAt ? (
                  <Text style={styles.muted}>Expires {new Date(expiresAt).toLocaleString()}</Text>
                ) : null}
                <View style={styles.row}>
                  <Pressable style={styles.ghost} onPress={copyInvite} accessibilityRole="button">
                    <Text style={styles.ghostText}>Copy link</Text>
                  </Pressable>
                  <Pressable style={styles.ghost} onPress={shareInvite} accessibilityRole="button">
                    <Text style={styles.ghostText}>Share</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <Text style={styles.section}>Have an invite?</Text>
            <TextInput
              style={styles.input}
              placeholder="Paste invite token or link"
              placeholderTextColor={colors.muted}
              value={redeemToken}
              onChangeText={setRedeemToken}
              autoCapitalize="none"
              accessibilityLabel="Invite token"
            />
            <Pressable
              style={styles.ghost}
              onPress={redeem}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ busy: state === "ACCEPTING" }}
            >
              {state === "ACCEPTING" ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <Text style={styles.ghostText}>Accept invite</Text>
              )}
            </Pressable>
          </>
        ) : null}

        <Pressable style={[styles.ghost, { marginTop: 24 }]} onPress={logout} accessibilityRole="button">
          <Text style={[styles.ghostText, { color: colors.danger }]}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  pad: { padding: 24, gap: 12 },
  title: { color: colors.ink, fontSize: 24, fontWeight: "700" },
  lead: { color: colors.muted, lineHeight: 22, marginBottom: 8 },
  section: { color: colors.ink, fontWeight: "600", marginTop: 8 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  cardTitle: { color: colors.accent, fontWeight: "700", fontSize: 16 },
  ink: { color: colors.ink, lineHeight: 22 },
  strong: { fontWeight: "700" },
  muted: { color: colors.muted, fontSize: 13 },
  qrWrap: {
    alignSelf: "center",
    padding: 12,
    backgroundColor: "#fff",
    borderRadius: 12,
  },
  token: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  row: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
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
    minHeight: 48,
    justifyContent: "center",
  },
  ctaText: { color: colors.accentInk, fontWeight: "700", fontSize: 16 },
  ghost: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    minHeight: 44,
    justifyContent: "center",
  },
  ghostText: { color: colors.ink, fontWeight: "600" },
});

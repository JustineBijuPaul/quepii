import React, { useCallback, useEffect, useRef, useState } from "react";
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
  | "PENDING_APPROVAL"
  | "WAITING_ON_PARTNER"
  | "CONNECTED"
  | "ACCEPTING"
  | "ERROR";

type PublicUser = {
  id: string;
  display_name?: string | null;
  username?: string | null;
};

function labelOf(u: PublicUser | null | undefined) {
  return u?.display_name?.trim() || u?.username || "Partner";
}

function extractToken(raw: string) {
  let token = raw.trim();
  try {
    const parsed = JSON.parse(token) as { token?: string };
    if (parsed?.token) return parsed.token;
  } catch {
    /* plain */
  }
  try {
    const url = new URL(token);
    return url.searchParams.get("token") || token;
  } catch {
    return token;
  }
}

/**
 * Invite link → partner requests → creator approves.
 */
export default function ConnectScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const [state, setState] = useState<ConnState>("loading");
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteUrlValue, setInviteUrlValue] = useState<string | null>(null);
  const [invitationId, setInvitationId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [redeemToken, setRedeemToken] = useState("");
  const [requester, setRequester] = useState<PublicUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoInviteTried = useRef(false);

  const inviteUrl = (token: string) =>
    `https://quepii.app/connect?token=${encodeURIComponent(token)}`;

  const refresh = useCallback(async () => {
    if (!(await getAccessToken())) {
      router.replace("/auth");
      return;
    }
    try {
      const c = await api.getConnection();
      if ("id" in c && c.id) {
        setPartnerName(labelOf(c.partner));
        setState("CONNECTED");
        await setPendingInviteToken(null);
        return;
      }
      const pending = c as {
        outbound_invite?: {
          invitation_id: string;
          status: "active" | "pending_acceptance";
          expires_at: string;
          requester: PublicUser | null;
        } | null;
        my_request?: {
          invitation_id: string;
          status: "pending_acceptance";
          expires_at: string;
          creator: PublicUser | null;
        } | null;
      };
      const outbound = pending.outbound_invite;
      const mine = pending.my_request;
      if (outbound?.status === "pending_acceptance") {
        setInvitationId(outbound.invitation_id);
        setRequester(outbound.requester);
        setExpiresAt(outbound.expires_at);
        setState("PENDING_APPROVAL");
        return;
      }
      if (mine?.status === "pending_acceptance") {
        setInvitationId(mine.invitation_id);
        setPartnerName(labelOf(mine.creator));
        setExpiresAt(mine.expires_at);
        setState("WAITING_ON_PARTNER");
        return;
      }
      setState("NO_PARTNER");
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

  // Auto-create invite for easier onboarding when not redeeming a link.
  useEffect(() => {
    if (state !== "NO_PARTNER" || redeemToken.trim() || autoInviteTried.current) return;
    autoInviteTried.current = true;
    let cancelled = false;
    (async () => {
      setBusy(true);
      setError(null);
      try {
        const invite = await api.createInvite();
        if (cancelled) return;
        setInvitationId(invite.invitation_id);
        setInviteToken(invite.token);
        setInviteUrlValue(invite.invite_url || inviteUrl(invite.token));
        setExpiresAt(invite.expires_at);
        setState("INVITE_CREATED");
      } catch (err) {
        if (!cancelled) setError(userFacingMessage(err, "Couldn't create an invite."));
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state, redeemToken]);

  useEffect(() => {
    if (state !== "PENDING_APPROVAL" && state !== "WAITING_ON_PARTNER") return;
    const id = setInterval(() => void refresh(), 4000);
    return () => clearInterval(id);
  }, [state, refresh]);

  async function createInvite() {
    setBusy(true);
    setError(null);
    try {
      const invite = await api.createInvite();
      setInvitationId(invite.invitation_id);
      setInviteToken(invite.token);
      setInviteUrlValue(invite.invite_url || inviteUrl(invite.token));
      setExpiresAt(invite.expires_at);
      setState("INVITE_CREATED");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't create an invite."));
    } finally {
      setBusy(false);
    }
  }

  async function shareInvite() {
    const url = inviteUrlValue || (inviteToken ? inviteUrl(inviteToken) : null);
    if (!url) return;
    await Share.share({
      message: `Join me on Quepii: ${url}`,
      url,
    });
  }

  async function copyInvite() {
    const url = inviteUrlValue || (inviteToken ? inviteUrl(inviteToken) : null);
    if (!url) return;
    await Clipboard.setStringAsync(url);
  }

  async function redeem() {
    if (busy) return;
    setBusy(true);
    setState("ACCEPTING");
    setError(null);
    try {
      const token = extractToken(redeemToken);
      if (!token) {
        setError("Paste an invite token or open a Quepii connection link.");
        setState("NO_PARTNER");
        return;
      }
      const pending = await api.redeemInvite(token);
      await setPendingInviteToken(null);
      setInvitationId(pending.invitation_id);
      setPartnerName(labelOf(pending.creator));
      setExpiresAt(pending.expires_at);
      setState("WAITING_ON_PARTNER");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't send connection request."));
      setState("NO_PARTNER");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!invitationId || busy) return;
    setBusy(true);
    setError(null);
    try {
      const connection = await api.acceptInvite(invitationId);
      setPartnerName(labelOf(connection.partner));
      setState("CONNECTED");
      router.replace("/chat");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't approve the request."));
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!invitationId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.rejectInvite(invitationId);
      setRequester(null);
      setInvitationId(null);
      setState("NO_PARTNER");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't reject the request."));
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
        <Text style={styles.title}>Invite your partner</Text>
        <Text style={styles.lead}>
          Share your link. When they request to join, you approve — then you can chat privately.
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

        {state === "PENDING_APPROVAL" ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Connection request</Text>
            <Text style={styles.ink}>
              <Text style={styles.strong}>{labelOf(requester)}</Text> wants to connect with you.
            </Text>
            <Pressable style={styles.cta} onPress={() => void approve()} disabled={busy}>
              <Text style={styles.ctaText}>{busy ? "Working…" : "Accept connection"}</Text>
            </Pressable>
            <Pressable style={styles.ghost} onPress={() => void reject()} disabled={busy}>
              <Text style={[styles.ghostText, { color: colors.danger }]}>Reject</Text>
            </Pressable>
          </View>
        ) : null}

        {state === "WAITING_ON_PARTNER" ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Waiting for approval</Text>
            <Text style={styles.ink}>
              Request sent to <Text style={styles.strong}>{partnerName ?? "your partner"}</Text>.
            </Text>
            <Pressable style={styles.ghost} onPress={() => void refresh()}>
              <Text style={styles.ghostText}>Refresh status</Text>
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

        {state === "INVITE_CREATED" || state === "NO_PARTNER" || state === "ERROR" ? (
          <>
            {state !== "INVITE_CREATED" ? (
              <Pressable
                style={styles.cta}
                onPress={createInvite}
                disabled={busy}
                accessibilityRole="button"
              >
                {busy ? (
                  <ActivityIndicator color={colors.accentInk} />
                ) : (
                  <Text style={styles.ctaText}>Create invite link</Text>
                )}
              </Pressable>
            ) : null}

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
                  {inviteUrlValue || inviteUrl(inviteToken)}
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
              disabled={busy || !redeemToken.trim()}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <Text style={styles.ghostText}>Request to connect</Text>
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

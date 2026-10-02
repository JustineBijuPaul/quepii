import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Screen } from "../src/components/Screen";
import { Stack, useRouter } from "expo-router";
import { api } from "../src/lib/api";
import { getAccessToken } from "../src/lib/session";
import { userFacingMessage } from "../src/lib/user-facing-error";
import { AsyncStateBanner } from "../src/components/AsyncStateBanner";
import { uploadEncryptedAvatar } from "../src/lib/avatar";
import { colors } from "../src/theme";

/**
 * Module 73 — edit display name / username / encrypted avatar.
 */
export default function EditProfileScreen() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [avatarSet, setAvatarSet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    (async () => {
      if (!(await getAccessToken())) {
        router.replace("/auth");
        return;
      }
      try {
        const me = await api.getProfile();
        setDisplayName(me.display_name ?? "");
        setUsername(me.username ?? "");
        setAvatarSet(Boolean(me.profile_photo?.media_id));
      } catch {
        /* form still usable */
      } finally {
        setBooting(false);
      }
    })();
  }, [router]);

  async function save() {
    if (loading) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await api.updateProfile({
        display_name: displayName.trim() || undefined,
        username: username.trim() || undefined,
      });
      setInfo("Profile saved.");
    } catch (err) {
      setError(userFacingMessage(err, "Couldn't save profile."));
    } finally {
      setLoading(false);
    }
  }

  async function pickAvatar() {
    if (loading) return;
    setError(null);
    setInfo(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library permission is required to set an avatar.");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (picked.canceled || !picked.assets[0]) return;
    setLoading(true);
    try {
      const asset = picked.assets[0];
      const res = await fetch(asset.uri);
      const buf = new Uint8Array(await res.arrayBuffer());
      await uploadEncryptedAvatar(buf, asset.mimeType ?? "image/jpeg");
      setAvatarSet(true);
      setInfo("Avatar updated. Encryption keys stay on this device.");
    } catch (err) {
      setError(userFacingMessage(err, "Avatar upload failed."));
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
      <Stack.Screen options={{ title: "Edit profile" }} />
      <View style={styles.form}>
        <Text style={styles.lead}>
          Your name and avatar are visible to your partner. Avatar files are encrypted before upload.
        </Text>
        <TextInput
          style={styles.input}
          placeholder="Display name"
          placeholderTextColor={colors.muted}
          value={displayName}
          onChangeText={setDisplayName}
          accessibilityLabel="Display name"
        />
        <TextInput
          style={styles.input}
          placeholder="Username (optional)"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          value={username}
          onChangeText={setUsername}
          accessibilityLabel="Username"
        />
        {info ? <Text style={styles.info}>{info}</Text> : null}
        {error ? (
          <AsyncStateBanner state="failed" title="Couldn't continue" description={error} />
        ) : null}
        <Pressable
          style={[styles.cta, loading && styles.disabled]}
          onPress={save}
          disabled={loading}
          accessibilityRole="button"
        >
          {loading ? (
            <ActivityIndicator color={colors.accentInk} />
          ) : (
            <Text style={styles.ctaText}>Save profile</Text>
          )}
        </Pressable>
        <Pressable
          style={[styles.secondary, loading && styles.disabled]}
          onPress={pickAvatar}
          disabled={loading}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryText}>
            {avatarSet ? "Replace avatar" : "Upload avatar"}
          </Text>
        </Pressable>
        {avatarSet ? (
          <Pressable
            onPress={async () => {
              setLoading(true);
              try {
                await api.clearAvatar();
                setAvatarSet(false);
                setInfo("Avatar removed.");
              } catch (err) {
                setError(userFacingMessage(err, "Couldn't remove avatar."));
              } finally {
                setLoading(false);
              }
            }}
            disabled={loading}
          >
            <Text style={styles.link}>Remove avatar</Text>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  form: { padding: 24, gap: 12 },
  lead: { color: colors.muted, lineHeight: 22, marginBottom: 4 },
  info: { color: colors.ink, lineHeight: 20 },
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
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryText: { color: colors.ink, fontWeight: "600" },
  link: { color: colors.muted, textAlign: "center", marginTop: 8 },
  disabled: { opacity: 0.7 },
});

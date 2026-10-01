import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
} from "@quepii/crypto";
import { QuepiiClient } from "@quepii/api-client";
import * as SecureStore from "expo-secure-store";
import { REFRESH_TOKEN_STORAGE_KEY } from "../src/lib/secure-storage";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://quepii.129.159.236.124.nip.io/api";

export default function AuthScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    setLoading(true);
    setError(null);
    try {
      const client = new QuepiiClient({ baseUrl: API_URL });
      if (mode === "register") {
        await client.register({
          email,
          password,
          display_name: displayName || undefined,
        });
      }
      const identity = generateIdentityKeyPair();
      const signed = generateSignedPreKey(identity.privateKey, 1);
      const otps = generateOneTimePreKeys(20, 1);
      // INV-CRYPTO-001: private identity key stays on device (SecureStore), never uploaded.
      await SecureStore.setItemAsync(
        "quepii.identity.private",
        encodePublicKey(identity.privateKey),
      );
      await SecureStore.setItemAsync(
        "quepii.spk.private",
        JSON.stringify({
          keyId: signed.keyId,
          privateKey: encodePublicKey(signed.privateKey),
        }),
      );
      await SecureStore.setItemAsync(
        "quepii.otp.private",
        JSON.stringify(
          otps.map((o) => ({
            keyId: o.keyId,
            privateKey: encodePublicKey(o.privateKey),
          })),
        ),
      );
      const result = await client.login({
        email,
        password,
        device: {
          platform: "android",
          device_name: "Quepii Android",
          identity_key: {
            algorithm: identity.algorithm,
            public_key: encodePublicKey(identity.publicKey),
          },
          signed_pre_key: {
            key_id: signed.keyId,
            public_key: encodePublicKey(signed.publicKey),
            signature: encodePublicKey(signed.signature),
          },
          one_time_pre_keys: otps.map((o) => ({
            key_id: o.keyId,
            public_key: encodePublicKey(o.publicKey),
          })),
        },
      });
      await SecureStore.setItemAsync("quepii.device.id", result.device.id);
      if (result.session.refresh_token) {
        await SecureStore.setItemAsync(
          REFRESH_TOKEN_STORAGE_KEY,
          result.session.refresh_token,
        );
      }
      await SecureStore.setItemAsync("quepii.session.access", result.session.access_token);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen options={{ title: mode === "register" ? "Create account" : "Sign in" }} />
      <View style={styles.form}>
        {mode === "register" ? (
          <TextInput
            style={styles.input}
            placeholder="Display name"
            placeholderTextColor="#6b7280"
            value={displayName}
            onChangeText={setDisplayName}
          />
        ) : null}
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#6b7280"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password (12+ characters)"
          placeholderTextColor="#6b7280"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable style={styles.cta} onPress={onSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#06140d" />
          ) : (
            <Text style={styles.ctaText}>
              {mode === "register" ? "Create account" : "Sign in"}
            </Text>
          )}
        </Pressable>
        <Pressable onPress={() => setMode(mode === "register" ? "login" : "register")}>
          <Text style={styles.switch}>
            {mode === "register"
              ? "Already have an account? Sign in"
              : "Need an account? Register"}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#0f1419" },
  form: { padding: 24, gap: 12 },
  input: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    backgroundColor: "rgba(255,255,255,0.04)",
    color: "#f2efe8",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
  },
  cta: {
    backgroundColor: "#3ecf8e",
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
  },
  ctaText: { color: "#06140d", fontWeight: "700", fontSize: 16 },
  switch: { color: "#a8b0b8", textAlign: "center", marginTop: 8 },
  error: { color: "#e85d5d" },
});

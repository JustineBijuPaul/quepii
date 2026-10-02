export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "https://quepii.129.225.113.86.nip.io/api";

export const WS_URL = API_URL.replace(/^http/, "ws");

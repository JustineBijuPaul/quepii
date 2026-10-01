import { QuepiiClient } from "@quepii/api-client";
import { clearSession, getAccessToken } from "./session";

export const api = new QuepiiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
  getAccessToken: () => getAccessToken(),
  onUnauthorized: () => {
    clearSession();
    if (typeof window !== "undefined") window.location.href = "/auth";
  },
});

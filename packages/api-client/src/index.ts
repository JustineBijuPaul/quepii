import type { ConnectionPublic, DevicePublic, MessageEnvelope, SessionTokens, UserPublic } from "@quepii/types";

export interface QuepiiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  onUnauthorized?: () => void;
}

async function parseJson(res: Response) {
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export class QuepiiClient {
  constructor(private readonly options: QuepiiClientOptions) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.options.getAccessToken
      ? await this.options.getAccessToken()
      : null;
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const res = await fetch(`${this.options.baseUrl}${path}`, { ...init, headers });
    if (res.status === 401) this.options.onUnauthorized?.();
    const body = await parseJson(res);
    if (!res.ok) {
      throw Object.assign(new Error(body?.error?.message ?? res.statusText), {
        status: res.status,
        body,
      });
    }
    return body as T;
  }

  register(input: { email: string; password: string; display_name?: string }) {
    return this.request<{ user: UserPublic; session: SessionTokens }>("/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  login(input: Record<string, unknown>) {
    return this.request<{ user: UserPublic; session: SessionTokens; device: DevicePublic }>(
      "/v1/auth/login",
      { method: "POST", body: JSON.stringify(input) },
    );
  }

  refresh(refresh_token: string) {
    return this.request<SessionTokens>("/v1/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token }),
    });
  }

  me() {
    return this.request<UserPublic>("/v1/me");
  }

  listDevices() {
    return this.request<{ devices: DevicePublic[] }>("/v1/devices");
  }

  getConnection() {
    return this.request<ConnectionPublic | { connection: null }>("/v1/connection");
  }

  createInvite() {
    return this.request<{ invitation_id: string; token: string; expires_at: string }>(
      "/v1/connection/invite",
      { method: "POST", body: "{}" },
    );
  }

  redeemInvite(token: string) {
    return this.request<ConnectionPublic>("/v1/connection/redeem", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }

  sendMessage(envelope: Omit<MessageEnvelope, "version" | "created_at" | "sender_device_id"> & {
    protocol_version?: number;
    idempotency_key?: string;
  }) {
    const headers: Record<string, string> = {};
    if (envelope.idempotency_key) headers["Idempotency-Key"] = envelope.idempotency_key;
    return this.request<{ message_id: string }>("/v1/messages", {
      method: "POST",
      headers,
      body: JSON.stringify(envelope),
    });
  }
}

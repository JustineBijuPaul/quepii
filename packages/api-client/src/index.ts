import type { ConnectionPublic, DevicePublic, MessageEnvelope, SessionTokens, UserPublic } from "@quepii/types";

export interface QuepiiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  onUnauthorized?: () => void;
}

export interface PartnerDevicePublic {
  id: string;
  platform: string;
  device_name: string | null;
  verification_status: string;
  status: string;
  last_seen_at: string | null;
  created_at: string;
  identity_algorithm: string;
  identity_key: string;
}

export interface PreKeyBundleResponse {
  device_id: string;
  identity_algorithm: string;
  identity_key: string;
  signed_pre_key: {
    id: number;
    public_key: string;
    signature: string;
  };
  one_time_pre_key: { id: number; public_key: string } | null;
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

  revokeDevice(deviceId: string) {
    return this.request<{ revoked: boolean }>(`/v1/devices/${deviceId}/revoke`, {
      method: "POST",
      body: "{}",
    });
  }

  getConnection() {
    return this.request<ConnectionPublic | { connection: null }>("/v1/connection");
  }

  listPartnerDevices() {
    return this.request<{
      connection_id: string;
      conversation_id: string;
      devices: PartnerDevicePublic[];
    }>("/v1/connection/devices");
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

  disconnect() {
    return this.request<{ disconnected: boolean }>("/v1/connection/disconnect", {
      method: "POST",
      body: "{}",
    });
  }

  getPrekeyBundle(deviceId: string) {
    return this.request<PreKeyBundleResponse>(`/v1/crypto/prekeys/${deviceId}`);
  }

  uploadPrekeys(body: {
    signed_pre_key?: { key_id: number; public_key: string; signature: string };
    one_time_pre_keys?: Array<{ key_id: number; public_key: string }>;
  }) {
    return this.request<{ uploaded: boolean }>("/v1/crypto/prekeys", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  syncMessages(conversationId: string, cursor?: string) {
    const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return this.request<{ messages: MessageEnvelope[]; next_cursor: string | null }>(
      `/v1/conversations/${conversationId}/messages${q}`,
    );
  }

  sync(cursor?: string) {
    const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return this.request<{ items: unknown[]; next_cursor: string | null }>(`/v1/sync${q}`);
  }

  ackMessage(messageId: string, status: "delivered" | "read" = "delivered") {
    return this.request<{ updated: boolean; status: string }>(`/v1/messages/${messageId}/ack`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
  }

  createMediaUploadSession(input: {
    kind?: string;
    media_type?: string;
    encrypted_size: number;
    ciphertext_hash?: string;
    encryption_version?: number;
    duration_seconds?: number;
  }) {
    return this.request<{
      media_id: string;
      upload_url: string;
      upload_mode: string;
      expires_at: string;
      max_encrypted_size: number;
    }>("/v1/media/upload-session", { method: "POST", body: JSON.stringify(input) });
  }

  async uploadMediaContent(mediaId: string, ciphertext: Uint8Array, accessToken?: string) {
    const token =
      accessToken ??
      (this.options.getAccessToken ? await this.options.getAccessToken() : null);
    const res = await fetch(`${this.options.baseUrl}/v1/media/${mediaId}/content`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/octet-stream",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: ciphertext as unknown as BodyInit,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      throw Object.assign(new Error(body?.error?.message ?? res.statusText), {
        status: res.status,
        body,
      });
    }
    return body as { uploaded: boolean; encrypted_size: number; ciphertext_hash: string };
  }

  completeMediaUpload(input: {
    media_id: string;
    encrypted_size: number;
    ciphertext_hash: string;
  }) {
    return this.request<{ media_id: string; status: string }>("/v1/media/complete", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  getMedia(mediaId: string) {
    return this.request<{
      media_id: string;
      download_url: string;
      download_mode: string;
      ciphertext_hash: string | null;
      encrypted_size: number;
    }>(`/v1/media/${mediaId}`);
  }

  linkMessageMedia(message_id: string, media_id: string) {
    return this.request<{ linked: boolean }>("/v1/media/link-message", {
      method: "POST",
      body: JSON.stringify({ message_id, media_id }),
    });
  }

  listStickerPacks() {
    return this.request<{ packs: Array<{ pack_id: string; name: string; is_builtin: boolean }> }>(
      "/v1/stickers/packs",
    );
  }

  getStickerPack(packId: string) {
    return this.request<{
      pack_id: string;
      stickers: Array<{ sticker_id: string; sticker_key: string }>;
    }>(`/v1/stickers/packs/${packId}`);
  }

  createSnap(input: {
    message_id: string;
    media_id: string;
    conversation_id: string;
    expires_at?: string;
    view_once?: boolean;
  }) {
    return this.request<{ snap_id: string; expires_at: string }>("/v1/snaps", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  openSnap(snapId: string) {
    return this.request<{ snap_id: string; media_id: string; opened_at: string }>(
      `/v1/snaps/${snapId}/open`,
      { method: "POST", body: "{}" },
    );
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

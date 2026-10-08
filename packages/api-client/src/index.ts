import type { ConnectionPublic, DevicePublic, MessageEnvelope, SessionTokens, UserPublic } from "@quepii/types";

export interface QuepiiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  /** Called when auth is unrecoverable (401 after refresh fail, or DEVICE/SESSION_REVOKED). */
  onUnauthorized?: () => void | Promise<void>;
  /**
   * Single-flight refresh. Return true if a new access token is available so the
   * failed request can be retried once. Do not call onUnauthorized from here.
   */
  refreshAccessToken?: () => Promise<boolean>;
  /** Include cookies (web refresh cookie). Mobile leaves this unset. */
  credentials?: RequestCredentials;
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

  private async request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
    const token = this.options.getAccessToken
      ? await this.options.getAccessToken()
      : null;
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const res = await fetch(`${this.options.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: init.credentials ?? this.options.credentials,
    });
    const body = await parseJson(res);

    if (res.status === 401 && !retried && this.options.refreshAccessToken) {
      const refreshed = await this.options.refreshAccessToken();
      if (refreshed) return this.request<T>(path, init, true);
    }

    const errCode = body?.error?.code as string | undefined;
    if (
      res.status === 401 ||
      errCode === "DEVICE_REVOKED" ||
      errCode === "SESSION_REVOKED"
    ) {
      await this.options.onUnauthorized?.();
    }

    if (!res.ok) {
      throw Object.assign(new Error(body?.error?.message ?? res.statusText), {
        status: res.status,
        body,
        code: errCode,
      });
    }
    return body as T;
  }

  register(input: { email: string; password: string; display_name?: string }) {
    // API returns user only; clients must login afterward to obtain a session.
    return this.request<{ user: UserPublic }>("/v1/auth/register", {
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

  refresh(refresh_token?: string) {
    return this.request<SessionTokens>("/v1/auth/refresh", {
      method: "POST",
      body: JSON.stringify(refresh_token ? { refresh_token } : {}),
    });
  }

  logout() {
    return this.request<{ ok: boolean }>("/v1/auth/logout", {
      method: "POST",
      body: "{}",
    });
  }

  logoutAll() {
    return this.request<{ ok: boolean }>("/v1/auth/logout-all", {
      method: "POST",
      body: "{}",
    });
  }

  /** Module 72 — always returns a generic success shape (anti-enumeration). */
  requestPasswordReset(email: string) {
    return this.request<{ sent: true; message: string; debug_token?: string }>(
      "/v1/auth/password/forgot",
      { method: "POST", body: JSON.stringify({ email }) },
    );
  }

  confirmPasswordReset(token: string, new_password: string) {
    return this.request<{
      password_changed: true;
      sessions_revoked: true;
      e2ee_note: string;
    }>("/v1/auth/password/reset", {
      method: "POST",
      body: JSON.stringify({ token, new_password }),
    });
  }

  changePassword(current_password: string, new_password: string) {
    return this.request<{ password_changed: true; sessions_revoked: true }>(
      "/v1/auth/password/change",
      {
        method: "POST",
        body: JSON.stringify({ current_password, new_password }),
      },
    );
  }

  me() {
    return this.request<UserPublic>("/v1/me");
  }

  getProfile() {
    return this.request<UserPublic>("/v1/me/profile");
  }

  updateMe(input: { display_name?: string; username?: string }) {
    return this.request<UserPublic>("/v1/me", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  updateProfile(input: { display_name?: string; username?: string }) {
    return this.request<UserPublic>("/v1/me/profile", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  createAvatarUploadSession(input: {
    media_type?: string;
    encrypted_size: number;
    ciphertext_hash?: string;
    encryption_version?: number;
  }) {
    return this.request<{
      media_id: string;
      upload_url: string;
      upload_mode: string;
      expires_at: string;
      max_encrypted_size: number;
    }>("/v1/me/avatar/upload-session", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  async uploadAvatarContent(mediaId: string, ciphertext: Uint8Array) {
    const token = this.options.getAccessToken
      ? await this.options.getAccessToken()
      : null;
    const headers = new Headers();
    headers.set("Content-Type", "application/octet-stream");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const res = await fetch(`${this.options.baseUrl}/v1/me/avatar/${mediaId}/content`, {
      method: "PUT",
      headers,
      body: ciphertext as unknown as BodyInit,
    });
    const body = await parseJson(res);
    if (!res.ok) {
      throw Object.assign(new Error(body?.error?.message ?? res.statusText), {
        status: res.status,
        body,
      });
    }
    return body as { uploaded: boolean; encrypted_size: number; ciphertext_hash: string };
  }

  completeAvatarUpload(input: {
    media_id: string;
    encrypted_size: number;
    ciphertext_hash: string;
  }) {
    return this.request<{
      media_id: string;
      status: string;
      profile_photo: { media_id: string };
    }>("/v1/me/avatar/complete", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  clearAvatar() {
    return this.request<{ profile_photo: null }>("/v1/me/avatar", {
      method: "DELETE",
      body: "{}",
    });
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
    return this.request<
      | ConnectionPublic
      | {
          connection: null;
          outbound_invite?: {
            invitation_id: string;
            status: "active" | "pending_acceptance";
            expires_at: string;
            requester: UserPublic | null;
          } | null;
          my_request?: {
            invitation_id: string;
            status: "pending_acceptance";
            expires_at: string;
            creator: UserPublic | null;
          } | null;
        }
    >("/v1/connection");
  }

  listPartnerDevices() {
    return this.request<{
      connection_id: string;
      conversation_id: string;
      devices: PartnerDevicePublic[];
    }>("/v1/connection/devices");
  }

  createInvite() {
    return this.request<{
      invitation_id: string;
      token: string;
      invite_url: string;
      expires_at: string;
    }>("/v1/connection/invite", { method: "POST", body: "{}" });
  }

  cancelInvite() {
    return this.request<{ cancelled: boolean }>("/v1/connection/invite/cancel", {
      method: "POST",
      body: "{}",
    });
  }

  /** Partner requests to join — waits for creator approval. */
  redeemInvite(token: string) {
    return this.request<{
      status: "pending_acceptance";
      invitation_id: string;
      expires_at: string;
      creator: UserPublic;
      message: string;
    }>("/v1/connection/redeem", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }

  /** Creator approves a pending connection request. */
  acceptInvite(invitationId: string) {
    return this.request<ConnectionPublic>("/v1/connection/accept", {
      method: "POST",
      body: JSON.stringify({ invitation_id: invitationId }),
    });
  }

  /** Creator rejects a pending connection request. */
  rejectInvite(invitationId: string) {
    return this.request<{ rejected: boolean }>("/v1/connection/reject", {
      method: "POST",
      body: JSON.stringify({ invitation_id: invitationId }),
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

  listSnaps() {
    return this.request<{
      snaps: Array<{
        snap_id: string;
        message_id: string;
        media_id: string;
        conversation_id: string;
        expires_at: string | null;
        view_once: boolean;
        opened_at: string | null;
        status?: string;
      }>;
    }>("/v1/snaps");
  }

  deleteSnap(snapId: string) {
    return this.request<{ deleted: boolean }>(`/v1/snaps/${snapId}`, {
      method: "DELETE",
      body: "{}",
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

  linkPreview(url: string) {
    return this.request<{
      provider: string;
      displayDomain: string;
      displayTitle: string;
      targetUrl: string;
      fetch_mode: string;
      thumbnail_url: null;
      description: null;
    }>("/v1/link-preview", {
      method: "POST",
      body: JSON.stringify({ url }),
    });
  }

  getPartnerPresence() {
    return this.request<{ state: string; shared: boolean }>("/v1/presence");
  }

  updatePresence(state: "online" | "away" | "offline" | "in_call") {
    return this.request<{ state: string }>("/v1/presence", {
      method: "POST",
      body: JSON.stringify({ state }),
    });
  }

  registerPushDevice(input: {
    platform: "android" | "ios" | "web";
    provider?: "fcm" | "apns" | "web_push";
    token: string;
    app_version?: string;
  }) {
    return this.request<{ registered: boolean; provider: string }>("/v1/notifications/devices", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  revokePushDevice() {
    return this.request<{ revoked: boolean }>("/v1/notifications/devices", {
      method: "DELETE",
      body: "{}",
    });
  }

  createCall(input: { call_type: "audio" | "video"; callee_device_id?: string }) {
    return this.request<{ call_id: string; status: string; call_type: string }>("/v1/calls", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  listCalls() {
    return this.request<{
      calls: Array<{
        call_id: string;
        call_type: string;
        status: string;
        started_at: string | null;
        ended_at: string | null;
        created_at: string;
        end_reason: string | null;
      }>;
    }>("/v1/calls");
  }

  getTurnCredentials() {
    return this.request<{
      ttl: number;
      servers: Array<{ urls: string[]; username?: string; credential?: string }>;
    }>("/v1/calls/turn-credentials");
  }

  callOffer(callId: string, sdp: string) {
    return this.request<{ call_id: string; action: string; ok: boolean }>(
      `/v1/calls/${callId}/offer`,
      { method: "POST", body: JSON.stringify({ sdp }) },
    );
  }

  callAnswer(callId: string, sdp: string) {
    return this.request<{ call_id: string; action: string; ok: boolean }>(
      `/v1/calls/${callId}/answer`,
      { method: "POST", body: JSON.stringify({ sdp }) },
    );
  }

  callIce(
    callId: string,
    input: { candidate: string; sdp_mid?: string; sdp_m_line_index?: number },
  ) {
    return this.request<{ call_id: string; action: string; ok: boolean }>(
      `/v1/calls/${callId}/ice`,
      { method: "POST", body: JSON.stringify(input) },
    );
  }

  endCall(callId: string) {
    return this.request<{ call_id: string; action: string; ok: boolean }>(
      `/v1/calls/${callId}/end`,
      { method: "POST", body: "{}" },
    );
  }

  rejectCall(callId: string) {
    return this.request<{ call_id: string; action: string; ok: boolean }>(
      `/v1/calls/${callId}/reject`,
      { method: "POST", body: "{}" },
    );
  }

  getSecuritySettings() {
    return this.request<{
      app_lock_enabled: boolean;
      biometric_unlock_enabled: boolean;
      screenshot_protection: boolean;
      auto_lock_timeout_seconds: number;
      lock_on_background: boolean;
    }>("/v1/security/settings");
  }

  patchSecuritySettings(input: Record<string, unknown>) {
    return this.request<Record<string, unknown>>("/v1/security/settings", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  getNotificationPreferences() {
    return this.request<{
      show_preview: boolean;
      push_enabled: boolean;
      privacy_mode: "full" | "generic" | "hidden";
    }>("/v1/notification/preferences");
  }

  patchNotificationPreferences(input: Record<string, unknown>) {
    return this.request<Record<string, unknown>>("/v1/notification/preferences", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  blockUser(user_id: string) {
    return this.request<{ blocked: boolean; blocked_user_id: string }>("/v1/blocks", {
      method: "POST",
      body: JSON.stringify({ user_id }),
    });
  }

  listBlocks() {
    return this.request<{
      blocks: Array<{ block_id: string; blocked_user_id: string; created_at: string }>;
    }>("/v1/blocks");
  }

  unblockUser(userId: string) {
    return this.request<{ unblocked: boolean }>(`/v1/blocks/${userId}`, {
      method: "DELETE",
      body: "{}",
    });
  }

  createReport(input: {
    reason: "HARASSMENT" | "SPAM" | "IMPERSONATION" | "SECURITY" | "OTHER";
    details?: string;
    context?: { message_id?: string; call_id?: string };
  }) {
    return this.request<{ report_id: string; status: string }>("/v1/reports", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }
}

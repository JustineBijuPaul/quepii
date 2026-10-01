/** Shared client/server types — never include server-only secrets. */

export type Platform = "android" | "ios" | "web";

export type UserStatus = "active" | "suspended" | "pending_deletion" | "deleted";

export type DeviceStatus = "active" | "revoked";

export type DeviceVerificationStatus =
  | "unverified"
  | "verified"
  | "changed"
  | "revoked";

export type ConnectionStatus = "connected" | "disconnected";

export type InvitationStatus = "active" | "redeemed" | "expired" | "revoked";

export type MessageType =
  | "text"
  | "media"
  | "voice_note"
  | "sticker"
  | "snap"
  | "link"
  | "system"
  | "call_event"
  | "reaction";

export type DeliveryStatus = "pending" | "delivered" | "read" | "failed";

export type CallType = "audio" | "video";

export type CallStatus =
  | "ringing"
  | "active"
  | "ended"
  | "missed"
  | "rejected"
  | "failed";

export interface UserPublic {
  id: string;
  username: string | null;
  display_name: string | null;
  profile_photo: { media_id: string } | null;
  email_verified?: boolean;
  created_at: string;
}

export interface DevicePublic {
  id: string;
  platform: Platform;
  device_name: string | null;
  app_version: string | null;
  os_version: string | null;
  verification_status: DeviceVerificationStatus;
  status: DeviceStatus;
  last_seen_at: string | null;
  is_current: boolean;
  created_at: string;
}

export interface ConnectionPublic {
  id: string;
  status: ConnectionStatus;
  partner: UserPublic;
  conversation_id: string;
  created_at: string;
}

export interface SessionTokens {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: "Bearer";
}

/** CRYPTOGRAPHY_SPEC §24 — ciphertext envelope (no plaintext). */
export interface MessageEnvelope {
  version: number;
  conversation_id: string;
  sender_device_id: string;
  recipient_device_id: string;
  message_id: string;
  message_type: MessageType;
  ciphertext: string;
  protocol_header?: string;
  created_at: string;
  delivery_metadata?: Record<string, unknown>;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

export interface SecurityEventPublic {
  id: string;
  event_type: string;
  created_at: string;
  metadata?: Record<string, unknown>;
}

export interface PrivacySettings {
  read_receipts: boolean;
  typing_indicators: boolean;
  last_seen: boolean;
  online_status: boolean;
  media_auto_download: boolean;
}

export interface NotificationPreferences {
  show_preview: boolean;
  push_enabled: boolean;
}

export interface SecuritySettings {
  app_lock_enabled: boolean;
  biometric_unlock_enabled: boolean;
  screenshot_protection: boolean;
}

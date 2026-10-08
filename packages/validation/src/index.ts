import { z } from "zod";

export const emailSchema = z.string().email().max(320);

export const registerSchema = z.object({
  email: emailSchema,
  /** Min 8 for easier onboarding; clients still encourage longer passwords. */
  password: z.string().min(8).max(128),
  display_name: z.string().min(1).max(80).optional(),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  device: z
    .object({
      device_id: z.string().uuid().optional(),
      platform: z.enum(["android", "ios", "web"]),
      device_name: z.string().max(120).optional(),
      app_version: z.string().max(40).optional(),
      os_version: z.string().max(40).optional(),
      identity_key: z.object({
        algorithm: z.string().min(1).max(64),
        public_key: z.string().min(1),
      }),
      signed_pre_key: z
        .object({
          key_id: z.coerce.number().int().nonnegative(),
          public_key: z.string().min(1),
          signature: z.string().min(1),
        })
        .optional(),
      one_time_pre_keys: z
        .array(
          z.object({
            key_id: z.coerce.number().int().nonnegative(),
            public_key: z.string().min(1),
          }),
        )
        .max(100)
        .optional(),
    })
    .optional(),
});

export const refreshSchema = z.object({
  refresh_token: z.string().min(20).optional(),
});

export const registerDeviceSchema = z.object({
  device_id: z.string().uuid().optional(),
  platform: z.enum(["android", "ios", "web"]),
  device_name: z.string().max(120).optional(),
  app_version: z.string().max(40).optional(),
  os_version: z.string().max(40).optional(),
  identity_key: z.object({
    algorithm: z.string().min(1).max(64),
    public_key: z.string().min(1),
  }),
  signed_pre_key: z.object({
    key_id: z.coerce.number().int().nonnegative(),
    public_key: z.string().min(1),
    signature: z.string().min(1),
  }),
  one_time_pre_keys: z
    .array(
      z.object({
        key_id: z.coerce.number().int().nonnegative(),
        public_key: z.string().min(1),
      }),
    )
    .max(100)
    .optional(),
});

export const updateMeSchema = z.object({
  display_name: z.string().min(1).max(80).optional(),
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_]+$/)
    .optional(),
});

export const redeemInviteSchema = z.object({
  token: z.string().min(16).max(256),
});

/** Creator approves or rejects a pending partner request. */
export const decideInviteSchema = z.object({
  invitation_id: z.string().uuid(),
});

export const sendMessageSchema = z.object({
  conversation_id: z.string().uuid(),
  message_id: z.string().uuid(),
  recipient_device_id: z.string().uuid(),
  message_type: z.enum([
    "text",
    "media",
    "voice_note",
    "sticker",
    "snap",
    "link",
    "system",
    "call_event",
    "reaction",
  ]),
  protocol_version: z.number().int().positive().default(1),
  /** Base64url ciphertext; bounded to keep Module 10 text envelopes sane (media uses Module 12). */
  ciphertext: z.string().min(1).max(96_000),
  protocol_header: z.string().max(4096).optional(),
  client_created_at: z.string().datetime().optional(),
  expires_at: z.string().datetime().optional(),
});

export const deliveryUpdateSchema = z.object({
  status: z.enum(["delivered", "read"]),
});

export const uploadPrekeysSchema = z.object({
  signed_pre_key: z
    .object({
      key_id: z.coerce.number().int().nonnegative(),
      public_key: z.string().min(1),
      signature: z.string().min(1),
    })
    .optional(),
  one_time_pre_keys: z
    .array(
      z.object({
        key_id: z.coerce.number().int().nonnegative(),
        public_key: z.string().min(1),
      }),
    )
    .max(100)
    .optional(),
});

export const createMediaUploadSchema = z.object({
  kind: z
    .enum(["image", "video", "document", "file", "voice_note", "snap", "thumbnail", "avatar"])
    .default("file"),
  media_type: z.string().max(64).optional(),
  encrypted_size: z.number().int().positive().max(100 * 1024 * 1024),
  ciphertext_hash: z.string().min(1).max(128).optional(),
  encryption_version: z.number().int().positive().default(1),
  /** Optional duration hint for voice notes (seconds); enforced client+server. */
  duration_seconds: z.number().int().positive().max(300).optional(),
});

/** Module 73 — avatar ciphertext size capped (encrypted image, not chat video). */
export const createAvatarUploadSchema = z.object({
  media_type: z.string().max(64).optional(),
  encrypted_size: z.number().int().positive().max(5 * 1024 * 1024),
  ciphertext_hash: z.string().min(1).max(128).optional(),
  encryption_version: z.number().int().positive().default(1),
});

export const setAvatarSchema = z.object({
  media_id: z.string().uuid(),
});

export const completeMediaUploadSchema = z.object({
  media_id: z.string().uuid(),
  encrypted_size: z.number().int().positive().max(100 * 1024 * 1024),
  ciphertext_hash: z.string().min(1).max(128),
});

export const createSnapSchema = z.object({
  message_id: z.string().uuid(),
  media_id: z.string().uuid(),
  conversation_id: z.string().uuid(),
  expires_at: z.string().datetime().optional(),
  view_once: z.boolean().default(true),
});

export const linkMessageMediaSchema = z.object({
  message_id: z.string().uuid(),
  media_id: z.string().uuid(),
});

export const privacySettingsSchema = z.object({
  read_receipts: z.boolean().optional(),
  typing_indicators: z.boolean().optional(),
  last_seen: z.boolean().optional(),
  online_status: z.boolean().optional(),
  media_auto_download: z.boolean().optional(),
});

export const notificationPreferencesSchema = z.object({
  show_preview: z.boolean().optional(),
  push_enabled: z.boolean().optional(),
  privacy_mode: z.enum(["full", "generic", "hidden"]).optional(),
});

export const securitySettingsSchema = z.object({
  app_lock_enabled: z.boolean().optional(),
  biometric_unlock_enabled: z.boolean().optional(),
  screenshot_protection: z.boolean().optional(),
  auto_lock_timeout_seconds: z.union([z.literal(0), z.literal(30), z.literal(60), z.literal(300), z.literal(900)]).optional(),
  lock_on_background: z.boolean().optional(),
});

export const linkPreviewSchema = z.object({
  url: z.string().min(1).max(2048),
});

export const registerPushDeviceSchema = z.object({
  platform: z.enum(["android", "ios", "web"]),
  provider: z.enum(["fcm", "apns", "web_push"]).optional(),
  token: z.string().min(8).max(4096),
  app_version: z.string().max(40).optional(),
});

export const createCallSchema = z.object({
  call_type: z.enum(["audio", "video"]),
  callee_device_id: z.string().uuid().optional(),
});

export const callSdpSchema = z.object({
  sdp: z.string().min(1).max(256_000),
});

export const callIceSchema = z.object({
  candidate: z.string().min(1).max(8192),
  sdp_mid: z.string().max(64).optional(),
  sdp_m_line_index: z.number().int().nonnegative().optional(),
});

export const requestEmailVerificationSchema = z.object({
  email: emailSchema,
});

export const confirmEmailVerificationSchema = z.object({
  email: emailSchema,
  code: z.string().min(6).max(12),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1).max(128),
  new_password: z.string().min(12).max(128),
});

/** Module 72 — account password recovery (not E2EE key recovery). */
export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export const confirmPasswordResetSchema = z.object({
  token: z.string().min(32).max(256),
  new_password: z.string().min(12).max(128),
});

export const createReportSchema = z.object({
  reason: z.enum(["HARASSMENT", "SPAM", "IMPERSONATION", "SECURITY", "OTHER"]),
  details: z.string().max(2000).optional(),
  /** Opaque ids only — never submit message plaintext unless user explicitly pastes into details. */
  context: z
    .object({
      message_id: z.string().uuid().optional(),
      call_id: z.string().uuid().optional(),
    })
    .optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;
export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;
export type CreateMediaUploadInput = z.infer<typeof createMediaUploadSchema>;
export type CreateAvatarUploadInput = z.infer<typeof createAvatarUploadSchema>;
export type SetAvatarInput = z.infer<typeof setAvatarSchema>;
export type CompleteMediaUploadInput = z.infer<typeof completeMediaUploadSchema>;
export type CreateSnapInput = z.infer<typeof createSnapSchema>;
export type RegisterPushDeviceInput = z.infer<typeof registerPushDeviceSchema>;
export type CreateCallInput = z.infer<typeof createCallSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;

-- Quepii initial schema
-- Source of truth: docs/DATABASE_SPEC.md
-- Security: ciphertext + public keys only; never store C4 plaintext or C5 private keys.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    id UUID PRIMARY KEY,
    email TEXT,
    email_normalized TEXT,
    phone_number TEXT,
    phone_normalized TEXT,
    username TEXT,
    display_name TEXT,
    profile_media_id UUID,
    -- One-partner invariant helper (DATABASE_SPEC §39)
    active_connection_id UUID,
    password_hash TEXT,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'suspended', 'pending_deletion', 'deleted')),
    email_verified_at TIMESTAMPTZ,
    phone_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX users_username_unique
    ON users (LOWER(username))
    WHERE deleted_at IS NULL AND username IS NOT NULL;

CREATE UNIQUE INDEX users_email_normalized_unique
    ON users (email_normalized)
    WHERE deleted_at IS NULL AND email_normalized IS NOT NULL;

CREATE UNIQUE INDEX users_phone_normalized_unique
    ON users (phone_normalized)
    WHERE deleted_at IS NULL AND phone_normalized IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Devices (Account ≠ Device ≠ Session ≠ Crypto Identity)
-- ---------------------------------------------------------------------------
CREATE TABLE devices (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform TEXT NOT NULL
        CHECK (platform IN ('android', 'ios', 'web')),
    app_version TEXT,
    os_version TEXT,
    device_name TEXT,
    identity_key_algorithm TEXT NOT NULL,
    identity_public_key BYTEA NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (verification_status IN ('unverified', 'verified', 'changed', 'revoked')),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'revoked')),
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);

CREATE INDEX devices_user_idx ON devices(user_id);
CREATE INDEX devices_active_idx ON devices(user_id, status);
CREATE UNIQUE INDEX devices_identity_key_unique ON devices(identity_public_key);

CREATE TABLE device_push_tokens (
    id UUID PRIMARY KEY,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('fcm', 'apns', 'web_push')),
    token TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ
);

CREATE INDEX device_push_tokens_device_idx ON device_push_tokens(device_id);

-- ---------------------------------------------------------------------------
-- Sessions (refresh token hash only — never raw refresh tokens)
-- ---------------------------------------------------------------------------
CREATE TABLE sessions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    refresh_token_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    ip_hash TEXT,
    user_agent_hash TEXT
);

CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE INDEX sessions_device_idx ON sessions(device_id);
CREATE INDEX sessions_active_idx ON sessions(user_id, revoked_at, expires_at);
CREATE UNIQUE INDEX sessions_refresh_token_hash_idx ON sessions(refresh_token_hash);

-- ---------------------------------------------------------------------------
-- Auth verifications (registration / login codes)
-- ---------------------------------------------------------------------------
CREATE TABLE auth_verifications (
    id UUID PRIMARY KEY,
    channel TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
    destination_normalized TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('register', 'login', 'recover')),
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX auth_verifications_destination_idx
    ON auth_verifications(destination_normalized, purpose);

-- ---------------------------------------------------------------------------
-- Connections + one-partner invariant
-- ---------------------------------------------------------------------------
CREATE TABLE connections (
    id UUID PRIMARY KEY,
    user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'connected'
        CHECK (status IN ('connected', 'disconnected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    disconnected_at TIMESTAMPTZ,
    CHECK (user_a_id < user_b_id)
);

CREATE INDEX connections_user_a_idx ON connections(user_a_id);
CREATE INDEX connections_user_b_idx ON connections(user_b_id);
CREATE INDEX connections_status_idx ON connections(status);

-- Membership rows for active connections; unique user_id enforces INV-DB one-partner
CREATE TABLE connection_members (
    connection_id UUID NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, user_id)
);

-- INV-DB-001: a user may have at most one active partner connection
CREATE UNIQUE INDEX connection_members_one_active_connection
    ON connection_members(user_id)
    WHERE is_active = true;

ALTER TABLE users
    ADD CONSTRAINT users_active_connection_fk
    FOREIGN KEY (active_connection_id) REFERENCES connections(id)
    ON DELETE SET NULL;

CREATE TABLE connection_invitations (
    id UUID PRIMARY KEY,
    creator_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'redeemed', 'expired', 'revoked')),
    expires_at TIMESTAMPTZ NOT NULL,
    redeemed_at TIMESTAMPTZ,
    redeemed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX connection_invitation_token_hash_idx
    ON connection_invitations(token_hash);
CREATE INDEX connection_invitation_creator_idx
    ON connection_invitations(creator_user_id);
CREATE INDEX connection_invitation_expiration_idx
    ON connection_invitations(expires_at);

-- ---------------------------------------------------------------------------
-- Conversations / messages (ciphertext only)
-- ---------------------------------------------------------------------------
CREATE TABLE conversations (
    id UUID PRIMARY KEY,
    connection_id UUID NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (connection_id)
);

CREATE TABLE messages (
    id UUID PRIMARY KEY,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_device_id UUID NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
    recipient_device_id UUID REFERENCES devices(id) ON DELETE RESTRICT,
    message_type TEXT NOT NULL
        CHECK (message_type IN (
            'text', 'media', 'voice_note', 'sticker', 'snap',
            'link', 'system', 'call_event', 'reaction'
        )),
    protocol_version INTEGER NOT NULL,
    ciphertext BYTEA NOT NULL,
    protocol_header BYTEA,
    ciphertext_hash BYTEA,
    client_created_at TIMESTAMPTZ,
    server_received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX messages_conversation_created_idx
    ON messages(conversation_id, server_received_at DESC, id DESC);
CREATE INDEX messages_sender_idx ON messages(sender_device_id);
CREATE INDEX messages_recipient_idx ON messages(recipient_device_id);
CREATE INDEX messages_expiration_idx
    ON messages(expires_at)
    WHERE expires_at IS NOT NULL;

CREATE TABLE message_delivery (
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    status TEXT NOT NULL
        CHECK (status IN ('pending', 'delivered', 'read', 'failed')),
    delivered_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    PRIMARY KEY (message_id, device_id)
);

CREATE INDEX message_delivery_device_idx ON message_delivery(device_id, status);
CREATE INDEX message_delivery_message_idx ON message_delivery(message_id);

CREATE TABLE message_idempotency (
    idempotency_key TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, idempotency_key)
);

-- ---------------------------------------------------------------------------
-- Crypto public material (never private keys)
-- ---------------------------------------------------------------------------
CREATE TABLE identity_keys (
    id UUID PRIMARY KEY,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    algorithm TEXT NOT NULL,
    public_key BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    retired_at TIMESTAMPTZ
);

CREATE INDEX identity_keys_device_idx ON identity_keys(device_id);

CREATE TABLE signed_prekeys (
    id UUID PRIMARY KEY,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    key_id BIGINT NOT NULL,
    public_key BYTEA NOT NULL,
    signature BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ,
    retired_at TIMESTAMPTZ,
    UNIQUE (device_id, key_id)
);

CREATE TABLE one_time_prekeys (
    id UUID PRIMARY KEY,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    key_id BIGINT NOT NULL,
    public_key BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    consumed_at TIMESTAMPTZ,
    UNIQUE (device_id, key_id)
);

CREATE INDEX one_time_prekeys_available_idx
    ON one_time_prekeys(device_id)
    WHERE consumed_at IS NULL;

-- ---------------------------------------------------------------------------
-- Media (encrypted blobs in object storage; metadata only here)
-- ---------------------------------------------------------------------------
CREATE TABLE media_objects (
    id UUID PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    object_key TEXT NOT NULL,
    media_type TEXT,
    encrypted_size BIGINT NOT NULL,
    ciphertext_hash BYTEA,
    storage_provider TEXT NOT NULL DEFAULT 's3',
    upload_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (upload_status IN ('pending', 'complete', 'failed', 'deleted')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX media_object_key_unique ON media_objects(object_key);
CREATE INDEX media_objects_owner_idx ON media_objects(owner_user_id);

CREATE TABLE message_media (
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    media_id UUID NOT NULL REFERENCES media_objects(id) ON DELETE CASCADE,
    PRIMARY KEY (message_id, media_id)
);

-- ---------------------------------------------------------------------------
-- Snaps
-- ---------------------------------------------------------------------------
CREATE TABLE snaps (
    id UUID PRIMARY KEY,
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    media_id UUID NOT NULL REFERENCES media_objects(id) ON DELETE CASCADE,
    opened_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX snaps_expiration_idx ON snaps(expires_at) WHERE deleted_at IS NULL;

-- ---------------------------------------------------------------------------
-- Stickers
-- ---------------------------------------------------------------------------
CREATE TABLE sticker_packs (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    is_builtin BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stickers (
    id UUID PRIMARY KEY,
    pack_id UUID NOT NULL REFERENCES sticker_packs(id) ON DELETE CASCADE,
    sticker_key TEXT NOT NULL,
    media_id UUID REFERENCES media_objects(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Calls (signaling metadata only; media is WebRTC E2EE path)
-- ---------------------------------------------------------------------------
CREATE TABLE calls (
    id UUID PRIMARY KEY,
    connection_id UUID NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
    initiator_device_id UUID NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
    call_type TEXT NOT NULL CHECK (call_type IN ('audio', 'video')),
    status TEXT NOT NULL DEFAULT 'ringing'
        CHECK (status IN ('ringing', 'active', 'ended', 'missed', 'rejected', 'failed')),
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX calls_connection_idx ON calls(connection_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Privacy / security settings
-- ---------------------------------------------------------------------------
CREATE TABLE notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    show_preview BOOLEAN NOT NULL DEFAULT false,
    push_enabled BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE privacy_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    read_receipts BOOLEAN NOT NULL DEFAULT true,
    typing_indicators BOOLEAN NOT NULL DEFAULT true,
    last_seen BOOLEAN NOT NULL DEFAULT true,
    online_status BOOLEAN NOT NULL DEFAULT true,
    media_auto_download BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE security_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    app_lock_enabled BOOLEAN NOT NULL DEFAULT false,
    biometric_unlock_enabled BOOLEAN NOT NULL DEFAULT false,
    screenshot_protection BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE security_events (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX security_events_user_idx
    ON security_events(user_id, created_at DESC);

CREATE TABLE audit_events (
    id UUID PRIMARY KEY,
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id UUID,
    request_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX audit_events_created_idx ON audit_events(created_at DESC);

CREATE TABLE deletion_jobs (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    stage TEXT NOT NULL DEFAULT 'revoke_access',
    attempts INTEGER NOT NULL DEFAULT 0,
    scheduled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX deletion_jobs_status_idx ON deletion_jobs(status, scheduled_at);

-- ---------------------------------------------------------------------------
-- Blocks / reports
-- ---------------------------------------------------------------------------
CREATE TABLE blocks (
    id UUID PRIMARY KEY,
    blocker_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (blocker_user_id <> blocked_user_id),
    UNIQUE (blocker_user_id, blocked_user_id)
);

CREATE TABLE reports (
    id UUID PRIMARY KEY,
    reporter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reported_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'reviewing', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reports_status_idx ON reports(status, created_at DESC);

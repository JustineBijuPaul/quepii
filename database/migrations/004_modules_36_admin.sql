-- Module 36: Administration — separate privileged principals (not user-role elevation).
-- Admins never receive plaintext message/media content.

CREATE TABLE admin_accounts (
    id UUID PRIMARY KEY,
    email TEXT NOT NULL,
    email_normalized TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL
        CHECK (role IN (
            'super_admin',
            'security_admin',
            'operations_admin',
            'support_admin',
            'read_only_admin'
        )),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'disabled')),
    mfa_required BOOLEAN NOT NULL DEFAULT true,
    last_step_up_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admin_sessions (
    id UUID PRIMARY KEY,
    admin_id UUID NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
    token_hash BYTEA NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    step_up_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX admin_sessions_admin_idx ON admin_sessions(admin_id, revoked_at);

CREATE TABLE feature_flags (
    key TEXT PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT false,
    description TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by_admin_id UUID REFERENCES admin_accounts(id) ON DELETE SET NULL
);

CREATE TABLE system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by_admin_id UUID REFERENCES admin_accounts(id) ON DELETE SET NULL
);

INSERT INTO system_settings (key, value) VALUES
  ('maintenance_mode', '{"enabled": false, "message": "Quepii is undergoing maintenance."}'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO feature_flags (key, enabled, description) VALUES
  ('calls_enabled', true, 'Audio/video calling'),
  ('snaps_enabled', true, 'Disappearing snaps'),
  ('link_preview_enabled', true, 'Local-only social link preview')
ON CONFLICT (key) DO NOTHING;

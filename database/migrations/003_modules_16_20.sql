-- Modules 16–20: privacy lock timeout, notification privacy mode, call participant device

ALTER TABLE security_settings
  ADD COLUMN IF NOT EXISTS auto_lock_timeout_seconds INTEGER NOT NULL DEFAULT 60
    CHECK (auto_lock_timeout_seconds IN (0, 30, 60, 300, 900)),
  ADD COLUMN IF NOT EXISTS lock_on_background BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE notification_preferences
  ADD COLUMN IF NOT EXISTS privacy_mode TEXT NOT NULL DEFAULT 'generic'
    CHECK (privacy_mode IN ('full', 'generic', 'hidden'));

ALTER TABLE calls
  ADD COLUMN IF NOT EXISTS callee_device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS end_reason TEXT;

CREATE INDEX IF NOT EXISTS calls_status_idx ON calls(status) WHERE status IN ('ringing', 'active');

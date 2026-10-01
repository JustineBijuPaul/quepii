-- Modules 11–15: sync cursors, media authorization context, snaps open locking, stickers seed

ALTER TABLE media_objects
  ADD COLUMN IF NOT EXISTS connection_id UUID REFERENCES connections(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'file'
    CHECK (kind IN ('image', 'video', 'document', 'file', 'voice_note', 'snap', 'thumbnail')),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS encryption_version INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS media_objects_connection_idx ON media_objects(connection_id)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS media_objects_expires_idx ON media_objects(expires_at)
  WHERE expires_at IS NOT NULL AND deleted_at IS NULL;

-- Per-device opaque sync cursor bookmark (optional client resume aid)
CREATE TABLE IF NOT EXISTS device_sync_cursors (
    device_id UUID PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
    cursor_token TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE snaps
  ADD COLUMN IF NOT EXISTS opened_by_device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS view_once BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS snaps_message_unique ON snaps(message_id);

CREATE INDEX IF NOT EXISTS stickers_pack_idx ON stickers(pack_id);
CREATE UNIQUE INDEX IF NOT EXISTS stickers_pack_key_unique ON stickers(pack_id, sticker_key);

-- Builtin sticker pack (asset references are opaque keys; no remote URLs)
INSERT INTO sticker_packs (id, name, is_builtin)
VALUES ('11111111-1111-1111-1111-111111111111', 'Quepii Basics', true)
ON CONFLICT DO NOTHING;

INSERT INTO stickers (id, pack_id, sticker_key) VALUES
  ('21111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'heart'),
  ('21111111-1111-1111-1111-111111111112', '11111111-1111-1111-1111-111111111111', 'smile'),
  ('21111111-1111-1111-1111-111111111113', '11111111-1111-1111-1111-111111111111', 'thumbs_up'),
  ('21111111-1111-1111-1111-111111111114', '11111111-1111-1111-1111-111111111111', 'sparkle'),
  ('21111111-1111-1111-1111-111111111115', '11111111-1111-1111-1111-111111111111', 'wave')
ON CONFLICT DO NOTHING;

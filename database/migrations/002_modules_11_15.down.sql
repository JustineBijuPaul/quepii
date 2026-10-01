DROP TABLE IF EXISTS device_sync_cursors;
DROP INDEX IF EXISTS snaps_message_unique;
DROP INDEX IF EXISTS stickers_pack_key_unique;
DROP INDEX IF EXISTS stickers_pack_idx;
DROP INDEX IF EXISTS media_objects_expires_idx;
DROP INDEX IF EXISTS media_objects_connection_idx;

ALTER TABLE snaps
  DROP COLUMN IF EXISTS opened_by_device_id,
  DROP COLUMN IF EXISTS view_once;

ALTER TABLE media_objects
  DROP COLUMN IF EXISTS connection_id,
  DROP COLUMN IF EXISTS kind,
  DROP COLUMN IF EXISTS expires_at,
  DROP COLUMN IF EXISTS encryption_version;

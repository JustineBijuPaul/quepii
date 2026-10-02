DROP INDEX IF EXISTS users_profile_media_idx;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_profile_media_id_fkey;
ALTER TABLE media_objects DROP CONSTRAINT IF EXISTS media_objects_kind_check;
ALTER TABLE media_objects
  ADD CONSTRAINT media_objects_kind_check
  CHECK (kind IN ('image', 'video', 'document', 'file', 'voice_note', 'snap', 'thumbnail'));

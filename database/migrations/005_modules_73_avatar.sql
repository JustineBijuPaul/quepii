-- Module 73: avatar media kind + profile_media FK
-- Avatars are encrypted ciphertext objects (same private storage as chat media).
-- Partner access is authorized via active connection + users.profile_media_id.

ALTER TABLE media_objects DROP CONSTRAINT IF EXISTS media_objects_kind_check;

ALTER TABLE media_objects
  ADD CONSTRAINT media_objects_kind_check
  CHECK (kind IN ('image', 'video', 'document', 'file', 'voice_note', 'snap', 'thumbnail', 'avatar'));

-- Optional FK: profile photo must reference a media object when set.
-- ON DELETE SET NULL so media GC can clear the pointer.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_profile_media_id_fkey'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_profile_media_id_fkey
      FOREIGN KEY (profile_media_id) REFERENCES media_objects(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS users_profile_media_idx ON users(profile_media_id)
  WHERE profile_media_id IS NOT NULL;

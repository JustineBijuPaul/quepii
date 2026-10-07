-- Two-sided connection: redeemer requests; creator must approve.
ALTER TABLE connection_invitations
  DROP CONSTRAINT IF EXISTS connection_invitations_status_check;

ALTER TABLE connection_invitations
  ADD CONSTRAINT connection_invitations_status_check
  CHECK (status IN ('active', 'pending_acceptance', 'redeemed', 'expired', 'revoked'));

CREATE INDEX IF NOT EXISTS connection_invitation_pending_idx
  ON connection_invitations(creator_user_id)
  WHERE status = 'pending_acceptance';

CREATE INDEX IF NOT EXISTS connection_invitation_redeemer_pending_idx
  ON connection_invitations(redeemed_by_user_id)
  WHERE status = 'pending_acceptance';

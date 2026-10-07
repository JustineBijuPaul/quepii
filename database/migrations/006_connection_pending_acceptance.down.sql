DROP INDEX IF EXISTS connection_invitation_redeemer_pending_idx;
DROP INDEX IF EXISTS connection_invitation_pending_idx;

-- Revert pending rows before restoring the old check.
UPDATE connection_invitations
SET status = 'revoked'
WHERE status = 'pending_acceptance';

ALTER TABLE connection_invitations
  DROP CONSTRAINT IF EXISTS connection_invitations_status_check;

ALTER TABLE connection_invitations
  ADD CONSTRAINT connection_invitations_status_check
  CHECK (status IN ('active', 'redeemed', 'expired', 'revoked'));

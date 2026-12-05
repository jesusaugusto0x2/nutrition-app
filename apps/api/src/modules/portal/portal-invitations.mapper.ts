import type { PortalInvitation } from '@nutri/schemas';
import type { PortalInvitationRow } from './portal-invitations.repository';

/** The clinic's view of an invitation: never the token hash. */
export function toPortalInvitation(row: PortalInvitationRow): PortalInvitation {
  return {
    id: row.id,
    inviteeType: row.inviteeType,
    invitedEmail: row.invitedEmail,
    sentAt: row.sentAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

import { z } from 'zod';
import { emailSchema, patientRelationshipSchema } from './auth.js';
import { idSchema, isoDateTimeSchema } from './common.js';

/** How long an invitation link works after it is sent (or resent). */
export const PORTAL_INVITATION_TTL_DAYS = 7;

/**
 * Who will use the portal: the patient themself (`self`) or a guardian. The
 * accepted invitation becomes a `patient_access` grant with this relationship.
 */
export const portalInviteeTypeSchema = patientRelationshipSchema;

/** Body of `POST /api/clinic/patients/:patientId/portal-invitations`. */
export const createPortalInvitationSchema = z.object({
  inviteeType: portalInviteeTypeSchema,
  email: emailSchema,
});

/**
 * A pending invitation as the clinic sees it. Never carries the link: the
 * token is stored only as a hash, so the link exists once, in the response
 * that created it (`portalInvitationWithLinkSchema`).
 */
export const portalInvitationSchema = z.object({
  id: idSchema,
  inviteeType: portalInviteeTypeSchema,
  invitedEmail: z.string(),
  sentAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
});

/** Response of create and resend: the only time the link is shown. */
export const portalInvitationWithLinkSchema = z.object({
  invitation: portalInvitationSchema,
  link: z.url(),
});

/** Response of `GET …/portal-invitations`: the pending one, if any. */
export const pendingPortalInvitationSchema = z.object({
  invitation: portalInvitationSchema.nullable(),
});

export type PortalInviteeType = z.infer<typeof portalInviteeTypeSchema>;
export type CreatePortalInvitationInput = z.infer<
  typeof createPortalInvitationSchema
>;
export type PortalInvitation = z.infer<typeof portalInvitationSchema>;
export type PortalInvitationWithLink = z.infer<
  typeof portalInvitationWithLinkSchema
>;
export type PendingPortalInvitation = z.infer<
  typeof pendingPortalInvitationSchema
>;

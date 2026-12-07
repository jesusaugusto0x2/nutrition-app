import { z } from 'zod';
import {
  emailSchema,
  passwordSchema,
  patientRelationshipSchema,
  signUpNameSchema,
} from './auth.js';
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

/**
 * Why a link no longer works: `expired` (seven days passed), `used` (it was
 * accepted) or `invalid` (unknown, cancelled, or replaced by a resend; the
 * three look the same on purpose).
 */
export const portalInvitationClosedStateSchema = z.enum([
  'expired',
  'used',
  'invalid',
]);

/**
 * What the invitation page shows before anyone signs in: only what the
 * design needs. It never says whether the invited email has an account.
 */
export const portalInvitationPreviewSchema = z.object({
  inviterName: z.string(),
  clinicName: z.string(),
  patientFirstName: z.string(),
  inviteeType: portalInviteeTypeSchema,
  invitedEmail: z.string(),
  expiresAt: isoDateTimeSchema,
});

/**
 * Response of `GET /api/auth/portal-invitations/:token`. `invitation` is set
 * only while the link is `pending`; a closed link carries its state alone.
 */
export const portalInvitationLookupSchema = z.object({
  state: z.enum(['pending', ...portalInvitationClosedStateSchema.options]),
  invitation: portalInvitationPreviewSchema.nullable(),
});

/**
 * Body of `POST /api/auth/portal-invitations/:token/accept-with-password`.
 * The email is the invitation's: it is never taken from the client.
 */
export const acceptPortalInvitationWithPasswordSchema = z.object({
  name: signUpNameSchema,
  password: passwordSchema,
});

/** Response of `POST /api/auth/portal-invitations/:token/accept`. */
export const acceptedPortalInvitationSchema = z.object({
  /** The new profile, for `?patient=` in the portal. */
  patientId: idSchema,
});

export type PortalInviteeType = z.infer<typeof portalInviteeTypeSchema>;
export type PortalInvitationClosedState = z.infer<
  typeof portalInvitationClosedStateSchema
>;
export type PortalInvitationPreview = z.infer<
  typeof portalInvitationPreviewSchema
>;
export type PortalInvitationLookup = z.infer<
  typeof portalInvitationLookupSchema
>;
export type AcceptPortalInvitationWithPassword = z.infer<
  typeof acceptPortalInvitationWithPasswordSchema
>;
export type AcceptedPortalInvitation = z.infer<
  typeof acceptedPortalInvitationSchema
>;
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

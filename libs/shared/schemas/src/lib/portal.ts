import { z } from 'zod';
import { patientRelationshipSchema } from './auth.js';
import { idSchema, isoDateSchema, isoDateTimeSchema } from './common.js';

// The portal is read-only and shows only shareable data. Every response schema
// here is an allowlist: a field that is not declared never leaves the API, so
// consultation notes, diagnoses, nutrition history, antecedents, phone,
// address and internal ids cannot be serialized by mistake.

/**
 * One portal profile: a grant to one patient record in one clinic. The same
 * person seen by two clinics has two records, so two profiles.
 */
export const portalProfileSchema = z.object({
  patientId: idSchema,
  firstName: z.string(),
  lastName: z.string(),
  birthDate: isoDateSchema,
  relationship: patientRelationshipSchema,
  clinicName: z.string(),
  /** IANA zone of the clinic: «today» (age, «hace N días») is computed in it. */
  timeZone: z.string(),
  /** Who sent the invitation («Tu nutricionista»); null for older grants. */
  invitedByName: z.string().nullable(),
});

/** Response of `GET /api/portal/me`: the active profiles, oldest first. */
export const portalMeSchema = z.object({
  profiles: z.array(portalProfileSchema),
});

/** A consultation as the portal shows it: measurements only, no notes. */
export const portalConsultationSchema = z.object({
  id: idSchema,
  date: isoDateSchema,
  weightKg: z.number(),
  heightM: z.number().nullable(),
  armCm: z.number().nullable(),
  waistCm: z.number().nullable(),
  legCm: z.number().nullable(),
  hipCm: z.number().nullable(),
});

/**
 * Response of `GET /api/portal/patients/:patientId/progress`: the patient's
 * consultations, newest first.
 */
export const portalProgressSchema = z.object({
  patientId: idSchema,
  consultations: z.array(portalConsultationSchema),
});

/**
 * An active portal grant as the clinic sees it on the patient's profile
 * (`GET /api/clinic/patients/:patientId/portal-access`).
 */
export const portalAccessSchema = z.object({
  id: idSchema,
  name: z.string(),
  email: z.string(),
  relationship: patientRelationshipSchema,
  activeSince: isoDateTimeSchema,
  lastAccessedAt: isoDateTimeSchema.nullable(),
});

export type PortalProfile = z.infer<typeof portalProfileSchema>;
export type PortalMe = z.infer<typeof portalMeSchema>;
export type PortalConsultation = z.infer<typeof portalConsultationSchema>;
export type PortalProgress = z.infer<typeof portalProgressSchema>;
export type PortalAccess = z.infer<typeof portalAccessSchema>;

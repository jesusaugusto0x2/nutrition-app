import { z } from 'zod';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  notInFutureAnywhereDateSchema,
  optionalTextSchema,
  timestampsSchema,
} from './common.js';

export const patientSexSchema = z.enum(['female', 'male']);

export const PATIENT_NAME_MAX_LENGTH = 100;
export const PATIENT_PHONE_MAX_LENGTH = 30;
export const PATIENT_ADDRESS_MAX_LENGTH = 300;

const nameSchema = z.string().trim().min(1).max(PATIENT_NAME_MAX_LENGTH);

/** Patient as returned by the clinic API. */
export const patientSchema = z
  .object({
    id: idSchema,
    firstName: z.string(),
    lastName: z.string(),
    birthDate: isoDateSchema,
    sex: patientSexSchema,
    phone: z.string().nullable(),
    address: z.string().nullable(),
    /**
     * When the patient was archived, or null while active. An archived
     * patient is hidden from the list, search, home and portal, and can be
     * restored.
     */
    archivedAt: isoDateTimeSchema.nullable(),
  })
  .extend(timestampsSchema.shape);

export const createPatientSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  birthDate: notInFutureAnywhereDateSchema,
  sex: patientSexSchema,
  phone: optionalTextSchema(PATIENT_PHONE_MAX_LENGTH),
  address: optionalTextSchema(PATIENT_ADDRESS_MAX_LENGTH),
});

export const updatePatientSchema = createPatientSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    error: 'At least one field must be provided',
  });

/** Sort orders of the clinic patient list. */
export const patientListSortSchema = z.enum(['recent', 'name']);

/**
 * Which patients the list shows: `active` (the default, everyday list) or
 * `archived` (the «Archivados» view, where they can be restored).
 */
export const patientListStatusSchema = z.enum(['active', 'archived']);

/** Query parameters of `GET /api/clinic/patients`. */
export const patientListQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  sort: patientListSortSchema.default('recent'),
  status: patientListStatusSchema.default('active'),
});

/**
 * Patient list item: the patient plus the weight summary of its latest
 * consultations. The trend is the weight difference against the previous
 * consultation; it is null with fewer than two consultations.
 */
export const patientListItemSchema = patientSchema.extend({
  lastConsultation: z
    .object({ date: isoDateSchema, weightKg: z.number() })
    .nullable(),
  currentWeight: z.number().nullable(),
  trendWeightKg: z.number().nullable(),
});

export type PatientSex = z.infer<typeof patientSexSchema>;
export type Patient = z.infer<typeof patientSchema>;
export type CreatePatientInput = z.infer<typeof createPatientSchema>;
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type PatientListSort = z.infer<typeof patientListSortSchema>;
export type PatientListStatus = z.infer<typeof patientListStatusSchema>;
export type PatientListQuery = z.infer<typeof patientListQuerySchema>;
export type PatientListItem = z.infer<typeof patientListItemSchema>;

import { z } from 'zod';
import {
  idSchema,
  isoDateSchema,
  notInFutureAnywhereDateSchema,
  optionalTextSchema,
  timeOfDaySchema,
  timestampsSchema,
} from './common.js';

// Metric units only: kilograms, meters and centimeters.
export const weightKgSchema = z.number().positive().max(500);
export const heightMSchema = z.number().min(0.3).max(2.6);
const centimetersSchema = z.number().positive().max(300);

/**
 * `first` is the patient's oldest consultation, every other one is a
 * `follow_up` («Control»). Derived on every read, never stored or sent by a
 * client: deleting or re-dating a consultation can change which one is first.
 */
export const consultationTypeSchema = z.enum(['first', 'follow_up']);

/** Consultation (visit) as returned by the clinic API. */
export const consultationSchema = z
  .object({
    id: idSchema,
    patientId: idSchema,
    date: isoDateSchema,
    /** Clinic-local hour; null when it was not recorded. */
    time: timeOfDaySchema.nullable(),
    type: consultationTypeSchema,
    weightKg: z.number(),
    heightM: z.number().nullable(),
    armCm: z.number().nullable(),
    waistCm: z.number().nullable(),
    legCm: z.number().nullable(),
    hipCm: z.number().nullable(),
    notes: z.string().nullable(),
  })
  .extend(timestampsSchema.shape);

export const createConsultationSchema = z.object({
  date: notInFutureAnywhereDateSchema,
  time: timeOfDaySchema.nullable().optional(),
  weightKg: weightKgSchema,
  heightM: heightMSchema.nullable().optional(),
  armCm: centimetersSchema.nullable().optional(),
  waistCm: centimetersSchema.nullable().optional(),
  legCm: centimetersSchema.nullable().optional(),
  hipCm: centimetersSchema.nullable().optional(),
  notes: optionalTextSchema(2000),
});

/**
 * Editing replaces the same editable fields as create with the same
 * validations: weight stays required, so a corrected consultation always
 * keeps at least one measurement. An optional field left out is cleared, the
 * hour included.
 */
export const updateConsultationSchema = createConsultationSchema;

export type ConsultationType = z.infer<typeof consultationTypeSchema>;
export type Consultation = z.infer<typeof consultationSchema>;
export type CreateConsultationInput = z.infer<typeof createConsultationSchema>;
export type UpdateConsultationInput = z.infer<typeof updateConsultationSchema>;

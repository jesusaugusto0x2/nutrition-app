import { z } from 'zod';
import { idSchema, isoDateSchema, timeOfDaySchema } from './common.js';
import { consultationTypeSchema } from './consultations.js';
import { patientSchema } from './patients.js';

/** How many recently viewed patients the home screen shows (design §7). */
export const RECENT_PATIENTS_LIMIT = 4;

/** The patient fields the home screen needs: name, and age and sex for display. */
const homePatientSchema = patientSchema.pick({
  id: true,
  firstName: true,
  lastName: true,
  birthDate: true,
  sex: true,
});

/**
 * A consultation registered today, with the weight change against the same
 * patient's previous consultation (null when it is the first one).
 */
export const homeTodayConsultationSchema = z.object({
  id: idSchema,
  time: timeOfDaySchema.nullable(),
  type: consultationTypeSchema,
  patient: homePatientSchema,
  weightKg: z.number(),
  weightChangeKg: z.number().nullable(),
});

/** A recently opened patient and the date of their latest consultation. */
export const homeRecentPatientSchema = homePatientSchema.extend({
  lastConsultationDate: isoDateSchema.nullable(),
});

/**
 * `GET /api/clinic/home`. `date` is the clinic's «today» the lists were built
 * for, so the screen shows the same day the server used.
 */
export const homeSchema = z.object({
  date: isoDateSchema,
  todayConsultations: z.array(homeTodayConsultationSchema),
  todayCount: z.number().int().nonnegative(),
  recentPatients: z.array(homeRecentPatientSchema),
  patientCount: z.number().int().nonnegative(),
});

export type HomeTodayConsultation = z.infer<typeof homeTodayConsultationSchema>;
export type HomeRecentPatient = z.infer<typeof homeRecentPatientSchema>;
export type Home = z.infer<typeof homeSchema>;

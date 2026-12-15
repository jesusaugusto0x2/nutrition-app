import { z } from 'zod';
import { timeZoneSchema } from './common.js';

/**
 * Body of `PATCH /api/clinic/settings` (owner only). Only the time zone is
 * editable for now; the screen to change it is #142.
 */
export const updateClinicSettingsSchema = z.object({
  timeZone: timeZoneSchema,
});

/** Response of `PATCH /api/clinic/settings`. */
export const clinicSettingsSchema = z.object({
  timeZone: z.string(),
});

export type UpdateClinicSettingsInput = z.infer<
  typeof updateClinicSettingsSchema
>;
export type ClinicSettings = z.infer<typeof clinicSettingsSchema>;

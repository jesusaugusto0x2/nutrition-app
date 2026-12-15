import {
  clinicSettingsSchema,
  updateClinicSettingsSchema,
} from '@nutri/schemas';
import { createZodDto } from 'nestjs-zod';

export class ClinicSettingsDto extends createZodDto(clinicSettingsSchema) {}

export class UpdateClinicSettingsDto extends createZodDto(
  updateClinicSettingsSchema,
) {}

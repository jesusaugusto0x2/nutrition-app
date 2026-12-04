import {
  idSchema,
  nutritionHistorySchema,
  patientNutritionHistorySchema,
  upsertNutritionHistorySchema,
} from '@nutri/schemas';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export class NutritionHistoryDto extends createZodDto(nutritionHistorySchema) {}

export class PatientNutritionHistoryDto extends createZodDto(
  patientNutritionHistorySchema,
) {}

export class UpsertNutritionHistoryDto extends createZodDto(
  upsertNutritionHistorySchema,
) {}

export class NutritionHistoryParamsDto extends createZodDto(
  z.object({ patientId: idSchema }),
) {}

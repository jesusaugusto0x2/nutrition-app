import { z } from 'zod';
import {
  idSchema,
  isoDateSchema,
  notInFutureAnywhereDateSchema,
  optionalTextSchema,
  timestampsSchema,
} from './common.js';
import { heightMSchema, weightKgSchema } from './consultations.js';

/**
 * Clinical antecedents of the nutrition history (§9.3), in the order the
 * form lists them. Labels are UI text (`t.nutritionHistory.antecedents` in
 * the web app); which ones apply to a patient by sex and age is decided by
 * `applicableAntecedents` in `@nutri/utils`.
 */
export const antecedentKeySchema = z.enum([
  'hypertension',
  'heartDisease',
  'cholesterol',
  'diabetes',
  'stress',
  'triglycerides',
  'insomnia',
  'headache',
  'allergies',
  'constipation',
  'fluidRetention',
  'lowBackPain',
  'menstruation',
  'menopause',
  'anxiety',
  'gastritis',
  'circulationProblems',
]);

export const ANTECEDENT_KEYS = antecedentKeySchema.options;

/**
 * Tri-state answer. «unanswered» is a real answer of the form (a second
 * tap clears Sí/No), distinct from «no».
 */
export const antecedentAnswerSchema = z.enum(['yes', 'no', 'unanswered']);

/** Answers by antecedent key; a key that is left out is unanswered. */
export const antecedentAnswersSchema = z.partialRecord(
  antecedentKeySchema,
  antecedentAnswerSchema,
);

export const NUTRITION_HISTORY_GUIDE_MAX_LENGTH = 500;
export const NUTRITION_HISTORY_DIAGNOSIS_MAX_LENGTH = 2000;
export const NUTRITION_HISTORY_OBSERVATIONS_MAX_LENGTH = 4000;
export const OTHER_PATHOLOGY_MAX_LENGTH = 100;
export const OTHER_PATHOLOGIES_MAX = 30;

/**
 * Nutrition history as returned by the clinic API: one editable history per
 * patient. `antecedents` lists every antecedent that applies to the patient,
 * `unanswered` included, and never one that does not apply. BMI is not
 * stored; it is computed from `weightKg` and `heightM`.
 */
export const nutritionHistorySchema = z
  .object({
    id: idSchema,
    patientId: idSchema,
    historyDate: isoDateSchema,
    weightKg: z.number().nullable(),
    heightM: z.number().nullable(),
    guide: z.string().nullable(),
    clinicalDiagnosis: z.string().nullable(),
    nutritionalDiagnosis: z.string().nullable(),
    antecedents: antecedentAnswersSchema,
    otherPathologies: z.array(z.string()),
    observations: z.string().nullable(),
  })
  .extend(timestampsSchema.shape);

/**
 * Response of `GET .../history`: `history` is null until the first save,
 * so "no history yet" is not confused with a missing patient (404).
 */
export const patientNutritionHistorySchema = z.object({
  history: nutritionHistorySchema.nullable(),
});

const otherPathologySchema = z
  .string()
  .trim()
  .min(1)
  .max(OTHER_PATHOLOGY_MAX_LENGTH);

/**
 * Body of `PUT .../history`. It replaces the whole history: a field left out
 * is cleared. Answering an antecedent that does not apply to the patient is
 * rejected by the API (it needs the patient's sex and birth date).
 */
export const upsertNutritionHistorySchema = z.object({
  historyDate: notInFutureAnywhereDateSchema,
  weightKg: weightKgSchema.nullable().optional(),
  heightM: heightMSchema.nullable().optional(),
  guide: optionalTextSchema(NUTRITION_HISTORY_GUIDE_MAX_LENGTH),
  clinicalDiagnosis: optionalTextSchema(NUTRITION_HISTORY_DIAGNOSIS_MAX_LENGTH),
  nutritionalDiagnosis: optionalTextSchema(
    NUTRITION_HISTORY_DIAGNOSIS_MAX_LENGTH,
  ),
  antecedents: antecedentAnswersSchema.default({}),
  otherPathologies: z
    .array(otherPathologySchema)
    .max(OTHER_PATHOLOGIES_MAX)
    .refine(
      (values) =>
        new Set(values.map((value) => value.toLocaleLowerCase('es'))).size ===
        values.length,
      { error: 'Pathologies must be unique' },
    )
    .default([]),
  observations: optionalTextSchema(NUTRITION_HISTORY_OBSERVATIONS_MAX_LENGTH),
});

export type AntecedentKey = z.infer<typeof antecedentKeySchema>;
export type AntecedentAnswer = z.infer<typeof antecedentAnswerSchema>;
export type AntecedentAnswers = z.infer<typeof antecedentAnswersSchema>;
export type NutritionHistory = z.infer<typeof nutritionHistorySchema>;
export type PatientNutritionHistory = z.infer<
  typeof patientNutritionHistorySchema
>;
export type UpsertNutritionHistoryInput = z.infer<
  typeof upsertNutritionHistorySchema
>;

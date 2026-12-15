import {
  type AntecedentAnswers,
  type AntecedentKey,
  type NutritionHistory,
  OTHER_PATHOLOGIES_MAX,
  heightMSchema,
  upsertNutritionHistorySchema,
  weightKgSchema,
} from '@nutri/schemas';
import {
  type AntecedentPatient,
  applicableAntecedents,
  isNotAfterToday,
} from '@nutri/utils';
import { z } from 'zod';
import { formatDate, formatQuantity } from '@/lib/format';
import {
  parseDateInput,
  parseDecimalInput,
  parseHeightInput,
} from '@/lib/parse';
import { todayIn } from '@/lib/time-zone';

/**
 * Form schema of the nutrition history: the shared upsert schema decides
 * the rules; date, weight and height arrive as typed text (parsed with
 * lib/parse) and leave as the API expects them. The date cannot be after
 * today in the clinic's `timeZone`. Refine messages are codes the form maps
 * to Spanish texts.
 */
export function historyFormSchema(
  patient: AntecedentPatient,
  timeZone: string,
) {
  return upsertNutritionHistorySchema.extend({
    historyDate: z
      .string()
      .refine(
        (value) => {
          const iso = parseDateInput(value);
          return (
            iso !== null &&
            isNotAfterToday(iso, todayIn(timeZone)) &&
            iso >= patient.birthDate
          );
        },
        { message: 'historyDate' },
      )
      .transform((value) => parseDateInput(value) as string),
    weightKg: optionalNumber(parseDecimalInput, weightKgSchema, 'weight'),
    heightM: optionalNumber(parseHeightInput, heightMSchema, 'height'),
  });
}

export type HistoryFormInput = z.input<ReturnType<typeof historyFormSchema>>;
export type HistoryFormValues = z.output<ReturnType<typeof historyFormSchema>>;

function optionalNumber(
  parse: (text: string) => number | null,
  schema: z.ZodNumber,
  code: string,
) {
  return z
    .string()
    .refine(
      (value) => value.trim() === '' || schema.safeParse(parse(value)).success,
      { message: code },
    )
    .transform((value) => (value.trim() === '' ? null : parse(value)));
}

/** Form values of a saved history, or of a new one dated `today`. */
export function historyFormDefaults(
  history: NutritionHistory | null,
  today: string,
): HistoryFormInput {
  return {
    historyDate: formatDate(history?.historyDate ?? today),
    weightKg:
      history?.weightKg == null
        ? ''
        : formatQuantity(history.weightKg, 'weight'),
    heightM:
      history?.heightM == null ? '' : formatQuantity(history.heightM, 'height'),
    guide: history?.guide ?? '',
    clinicalDiagnosis: history?.clinicalDiagnosis ?? '',
    nutritionalDiagnosis: history?.nutritionalDiagnosis ?? '',
    antecedents: history?.antecedents ?? {},
    otherPathologies: history?.otherPathologies ?? [],
    observations: history?.observations ?? '',
  };
}

/**
 * Antecedents shown for the typed history date (age is judged on it); a
 * date that cannot be read yet falls back to `today`.
 */
export function visibleAntecedents(
  patient: AntecedentPatient,
  historyDateText: string,
  today: string,
): AntecedentKey[] {
  const typed = parseDateInput(historyDateText);
  const onDate = typed !== null && typed >= patient.birthDate ? typed : today;
  return applicableAntecedents(patient, onDate);
}

/**
 * Answers to send: only applicable keys, so an answer left behind by a
 * date change never reaches the API (which rejects it).
 */
export function answersToSend(
  answers: AntecedentAnswers,
  applicable: readonly AntecedentKey[],
): AntecedentAnswers {
  const result: AntecedentAnswers = {};
  for (const key of applicable) {
    const answer = answers[key];
    if (answer === 'yes' || answer === 'no') {
      result[key] = answer;
    }
  }
  return result;
}

/** «X respondidos · Y sin responder» over the applicable antecedents. */
export function countAnswers(
  answers: AntecedentAnswers,
  applicable: readonly AntecedentKey[],
): { answered: number; unanswered: number } {
  const answered = applicable.filter(
    (key) => answers[key] === 'yes' || answers[key] === 'no',
  ).length;
  return { answered, unanswered: applicable.length - answered };
}

/**
 * Why a typed pathology cannot be added, or `null` when it can: blank,
 * repeated (ignoring case, like the API) or over the limit.
 */
export function pathologyProblem(
  name: string,
  current: readonly string[],
): 'blank' | 'duplicate' | 'limit' | null {
  const trimmed = name.trim();
  if (trimmed === '') {
    return 'blank';
  }
  if (current.length >= OTHER_PATHOLOGIES_MAX) {
    return 'limit';
  }
  const lower = trimmed.toLocaleLowerCase('es');
  return current.some((item) => item.toLocaleLowerCase('es') === lower)
    ? 'duplicate'
    : null;
}

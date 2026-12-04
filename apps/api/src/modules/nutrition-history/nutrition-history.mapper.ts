import type {
  AntecedentAnswers,
  NutritionHistory,
  Patient,
} from '@nutri/schemas';
import { applicableAntecedents } from '@nutri/utils';
import type { NutritionHistoryRow } from './nutrition-history.repository';

type AntecedentPatient = Pick<Patient, 'sex' | 'birthDate'>;

/**
 * Maps a database row to the API shape. Internal columns are not exposed.
 * `antecedents` lists every antecedent that applies to the patient on the
 * history date (`unanswered` when it has no stored answer) and drops stored
 * answers that no longer apply, e.g. after the patient's sex was corrected.
 */
export function toNutritionHistory(
  row: NutritionHistoryRow,
  patient: AntecedentPatient,
): NutritionHistory {
  return {
    id: row.id,
    patientId: row.patientId,
    historyDate: row.historyDate,
    weightKg: row.weightKg,
    heightM: row.heightM,
    guide: row.guide,
    clinicalDiagnosis: row.clinicalDiagnosis,
    nutritionalDiagnosis: row.nutritionalDiagnosis,
    antecedents: answersFor(row, patient),
    otherPathologies: row.otherPathologies,
    observations: row.observations,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function answersFor(
  row: NutritionHistoryRow,
  patient: AntecedentPatient,
): AntecedentAnswers {
  // Writes reject a history date before birth, but the birth date can be
  // edited afterwards; age is then read on the birth date instead of failing.
  const onDate =
    row.historyDate < patient.birthDate ? patient.birthDate : row.historyDate;
  const answers: AntecedentAnswers = {};
  for (const key of applicableAntecedents(patient, onDate)) {
    answers[key] = row.antecedents[key] ?? 'unanswered';
  }
  return answers;
}

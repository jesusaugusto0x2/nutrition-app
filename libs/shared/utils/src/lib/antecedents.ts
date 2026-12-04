import {
  ANTECEDENT_KEYS,
  type AntecedentKey,
  type PatientSex,
} from '@nutri/schemas';
import { calculateAge } from './age.js';

/** Who an antecedent applies to; an antecedent without one applies to all. */
export interface AntecedentCondition {
  sex: PatientSex;
  /** Minimum age in completed years on the history date. */
  minAge: number;
}

/**
 * Antecedents that only apply to some patients (§9.3: the form hides
 * «Menopausia» when it does not apply by sex or age). The ages are a
 * product decision recorded in docs/patients.md («Nutrition history data
 * (#87)»): menstruation from 9 years (earliest usual menarche), menopause
 * from 40 (the design's 34-year-old woman does not see it).
 */
export const ANTECEDENT_CONDITIONS: Readonly<
  Partial<Record<AntecedentKey, AntecedentCondition>>
> = {
  menstruation: { sex: 'female', minAge: 9 },
  menopause: { sex: 'female', minAge: 40 },
};

export interface AntecedentPatient {
  sex: PatientSex;
  birthDate: string;
}

/**
 * Whether `key` applies to the patient on `onDate` (`YYYY-MM-DD`, the
 * history date).
 *
 * @throws RangeError when `onDate` is before the birth date.
 */
export function isAntecedentApplicable(
  key: AntecedentKey,
  patient: AntecedentPatient,
  onDate: string,
): boolean {
  const condition = ANTECEDENT_CONDITIONS[key];
  if (!condition) {
    return true;
  }
  return (
    patient.sex === condition.sex &&
    calculateAge(patient.birthDate, onDate) >= condition.minAge
  );
}

/** Every antecedent that applies to the patient on `onDate`, in form order. */
export function applicableAntecedents(
  patient: AntecedentPatient,
  onDate: string,
): AntecedentKey[] {
  return ANTECEDENT_KEYS.filter((key) =>
    isAntecedentApplicable(key, patient, onDate),
  );
}

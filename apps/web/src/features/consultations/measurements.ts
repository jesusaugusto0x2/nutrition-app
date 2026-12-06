import type { Consultation } from '@nutri/schemas';
import { calculateBmi, type MeasureKey } from '@nutri/utils';
import { t } from '@/i18n';
import { type Quantity, unitOf } from '@/lib/format';

/** Measurement fields the user records in every consultation. */
export type { MeasureKey };

/**
 * The measurement fields of a consultation: what the records table, the
 * record cards and the totals read. The portal's consultations (no notes)
 * have exactly this shape too.
 */
export type MeasuredConsultation = Pick<
  Consultation,
  | 'id'
  | 'date'
  | 'weightKg'
  | 'heightM'
  | 'armCm'
  | 'waistCm'
  | 'legCm'
  | 'hipCm'
>;

export interface MeasureColumn {
  key: MeasureKey | 'heightM' | 'bmi';
  label: string;
  quantity: Quantity;
}

/** Columns of the records table and cells of the record card, in order. */
export const measureColumns: readonly MeasureColumn[] = [
  { key: 'weightKg', label: t.consultations.weight, quantity: 'weight' },
  { key: 'bmi', label: t.consultations.bmi, quantity: 'bmi' },
  { key: 'armCm', label: t.consultations.arm, quantity: 'length' },
  { key: 'waistCm', label: t.consultations.waist, quantity: 'length' },
  { key: 'legCm', label: t.consultations.leg, quantity: 'length' },
  { key: 'hipCm', label: t.consultations.hip, quantity: 'length' },
];

/**
 * Height as a column of its own: not in the staff table, where it is
 * recorded once, but in the portal for minors, whose height changes.
 */
export const heightColumn: MeasureColumn = {
  key: 'heightM',
  label: t.consultations.height,
  quantity: 'height',
};

/** Header text with its unit, e.g. «Peso (kg)»; BMI has none. */
export function columnHeader(column: MeasureColumn): string {
  return column.key === 'bmi'
    ? column.label
    : t.consultations.withUnit(column.label, unitOf(column.quantity));
}

/**
 * Most recent height recorded, used for consultations without one (height
 * is usually measured once). Expects consultations most recent first.
 */
export function latestHeight(
  consultations: readonly Pick<Consultation, 'heightM'>[],
): number | null {
  return consultations.find((c) => c.heightM !== null)?.heightM ?? null;
}

/** BMI of a consultation, with its own height or the fallback. */
export function bmiOf(
  consultation: Pick<Consultation, 'weightKg' | 'heightM'>,
  fallbackHeightM: number | null,
): number | null {
  const height = consultation.heightM ?? fallbackHeightM;
  return height === null ? null : calculateBmi(consultation.weightKg, height);
}

/** Value of a column for a consultation; `null` when not recorded. */
export function columnValue(
  column: MeasureColumn,
  consultation: MeasuredConsultation,
  fallbackHeightM: number | null,
): number | null {
  return column.key === 'bmi'
    ? bmiOf(consultation, fallbackHeightM)
    : consultation[column.key];
}

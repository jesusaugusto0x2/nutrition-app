import type { Consultation } from '@nutri/schemas';
import { calculateBmi } from './bmi.js';
import type { ConsultationMeasurements } from './consultation-diff.js';
import { roundTo } from './rounding.js';

export interface WeightSummaryPoint {
  date: string;
  weightKg: number;
  /** `null` when that consultation has no height. */
  bmi: number | null;
}

export interface WeightEvolutionSummary {
  /** Oldest consultation of the list: the baseline. */
  initial: WeightSummaryPoint;
  /** Most recent consultation. */
  current: WeightSummaryPoint;
  /** current − initial, rounded to 2 decimals. */
  changeKg: number;
  /** changeKg as a percentage of the initial weight, rounded to 1 decimal. */
  changePercent: number;
}

/**
 * Initial/current weight cards and total change of the profile summary,
 * derived from the consultation list the API returns newest-first. `null`
 * when the patient has no consultations.
 */
export function summarizeWeightEvolution(
  newestFirst: readonly ConsultationMeasurements[],
): WeightEvolutionSummary | null {
  const current = newestFirst.at(0);
  const initial = newestFirst.at(-1);
  if (!current || !initial) {
    return null;
  }

  const changeKg = roundTo(current.weightKg - initial.weightKg, 2);
  return {
    initial: {
      date: initial.date,
      weightKg: initial.weightKg,
      bmi: bmiOf(initial),
    },
    current: {
      date: current.date,
      weightKg: current.weightKg,
      bmi: bmiOf(current),
    },
    changeKg,
    changePercent: roundTo((changeKg / initial.weightKg) * 100, 1),
  };
}

/**
 * Points for the weight evolution chart, oldest first. `quantity` 'weight'
 * uses the weight; the measurement series come with their own helpers.
 */
export function toWeightChartPoints(
  newestFirst: readonly Pick<Consultation, 'date' | 'weightKg'>[],
): { date: string; value: number }[] {
  return [...newestFirst].reverse().map((consultation) => ({
    date: consultation.date,
    value: consultation.weightKg,
  }));
}

function bmiOf(consultation: ConsultationMeasurements): number | null {
  return consultation.heightM === null
    ? null
    : calculateBmi(consultation.weightKg, consultation.heightM);
}

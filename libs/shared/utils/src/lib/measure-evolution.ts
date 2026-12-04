import type { ConsultationMeasurements } from './consultation-diff.js';

/** Measurements recorded per consultation that have an evolution chart. */
export type MeasureKey = 'weightKg' | 'waistCm' | 'hipCm' | 'armCm' | 'legCm';

export interface MeasurePoint {
  /** Calendar date `YYYY-MM-DD`. */
  date: string;
  value: number;
}

/**
 * Chart points of one measurement, oldest first, from consultations listed
 * most recent first (the order the API returns). Consultations that did not
 * record that measurement are skipped, so the series may be shorter than
 * the list and may be empty; the weight series never is, since every
 * consultation records a weight.
 */
export function toMeasureChartPoints(
  newestFirst: readonly Pick<ConsultationMeasurements, 'date' | MeasureKey>[],
  key: MeasureKey,
): MeasurePoint[] {
  const points: MeasurePoint[] = [];
  for (let index = newestFirst.length - 1; index >= 0; index--) {
    const consultation = newestFirst[index];
    const value = consultation[key];
    if (value !== null) {
      points.push({ date: consultation.date, value });
    }
  }
  return points;
}

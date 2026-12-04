import type { ConsultationMeasurements } from './consultation-diff.js';
import { roundTo } from './rounding.js';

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

/** Body measurements (not weight) summarized in the profile summary. */
export type LengthMeasureKey = Exclude<MeasureKey, 'weightKg'>;

/** Order of the summary's measurements card, as designed. */
export const LENGTH_MEASURE_KEYS: readonly LengthMeasureKey[] = [
  'waistCm',
  'hipCm',
  'armCm',
  'legCm',
];

export interface MeasureChange {
  key: LengthMeasureKey;
  /** First consultation that recorded it: the baseline. */
  first: MeasurePoint;
  /** Latest consultation that recorded it; `null` with a single value. */
  last: MeasurePoint | null;
  /** last − first, rounded to 2 decimals; `null` with a single value. */
  change: number | null;
}

export interface MeasureChangesSummary {
  /** Earliest baseline among the measurements: «cambio desde el …». */
  since: string;
  /** Recorded measurements in the card's order; never-recorded ones are left out. */
  changes: MeasureChange[];
}

/**
 * Total change of each body measurement for the summary tab (#116). Each
 * measurement compares the first and the latest consultation that recorded
 * it, so a measurement taken from the second consultation on still gets a
 * total change. `null` when no consultation recorded any measurement.
 */
export function summarizeMeasureChanges(
  newestFirst: readonly Pick<ConsultationMeasurements, 'date' | MeasureKey>[],
): MeasureChangesSummary | null {
  const changes: MeasureChange[] = [];
  for (const key of LENGTH_MEASURE_KEYS) {
    const points = toMeasureChartPoints(newestFirst, key);
    const first = points.at(0);
    if (!first) {
      continue;
    }
    const last = points.length > 1 ? (points.at(-1) ?? null) : null;
    changes.push({
      key,
      first,
      last,
      change: last ? roundTo(last.value - first.value, 2) : null,
    });
  }
  if (changes.length === 0) {
    return null;
  }
  const since = changes
    .map((change) => change.first.date)
    .reduce((earliest, date) => (date < earliest ? date : earliest));
  return { since, changes };
}

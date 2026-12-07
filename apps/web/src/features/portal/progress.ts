import type { PortalConsultation } from '@nutri/schemas';
import {
  daysBetween,
  type MeasureKey,
  type MeasurePoint,
  summarizeWeightEvolution,
  toMeasureChartPoints,
} from '@nutri/utils';
import {
  bmiOf,
  heightColumn,
  latestHeight,
  type MeasureColumn,
  measureColumns,
} from '@/features/consultations/measurements';

/** The four cards of the portal home, from consultations newest first. */
export interface PortalHomeSummary {
  current: { date: string; weightKg: number };
  /** `null` with a single consultation: nothing to compare yet. */
  totalChange: { changeKg: number; since: string } | null;
  /** Latest weight with the latest known height; `null` without height. */
  bmi: number | null;
  latest: { date: string; daysAgo: number; count: number };
}

/** `null` when the profile has no consultations yet. */
export function summarizeHome(
  newestFirst: readonly PortalConsultation[],
  today: string,
): PortalHomeSummary | null {
  const evolution = summarizeWeightEvolution(newestFirst);
  const current = newestFirst[0];
  if (!evolution || !current) {
    return null;
  }

  return {
    current: { date: current.date, weightKg: current.weightKg },
    totalChange:
      newestFirst.length > 1
        ? { changeKg: evolution.changeKg, since: evolution.initial.date }
        : null,
    bmi: bmiOf(current, latestHeight(newestFirst)),
    latest: {
      date: current.date,
      daysAgo: Math.max(0, daysBetween(current.date, today)),
      count: newestFirst.length,
    },
  };
}

/** A charted measurement: the staff ones plus height for minors. */
export type PortalMetricKey = MeasureKey | 'heightM';

export type PortalChartColumn = MeasureColumn & { key: PortalMetricKey };

const column = (key: PortalMetricKey) =>
  (key === 'heightM'
    ? heightColumn
    : measureColumns.find((c) => c.key === key)) as PortalChartColumn;

/**
 * Charts of the progress screen in the design's order. Minors also chart
 * their height, which changes as they grow; adults record it once.
 */
export function portalChartColumns(minor: boolean): PortalChartColumn[] {
  const keys: PortalMetricKey[] = minor
    ? ['weightKg', 'heightM', 'waistCm', 'hipCm', 'armCm', 'legCm']
    : ['weightKg', 'waistCm', 'hipCm', 'armCm', 'legCm'];
  return keys.map(column);
}

/** Columns of the records: height after weight for minors. */
export function portalRecordColumns(minor: boolean): readonly MeasureColumn[] {
  if (!minor) {
    return measureColumns;
  }
  const [weight, ...rest] = measureColumns;
  return weight ? [weight, heightColumn, ...rest] : measureColumns;
}

/** Points of one chart, oldest first; skips consultations without it. */
export function portalChartPoints(
  newestFirst: readonly PortalConsultation[],
  key: PortalMetricKey,
): MeasurePoint[] {
  if (key !== 'heightM') {
    return toMeasureChartPoints(newestFirst, key);
  }
  const points: MeasurePoint[] = [];
  for (const consultation of [...newestFirst].reverse()) {
    if (consultation.heightM !== null) {
      points.push({ date: consultation.date, value: consultation.heightM });
    }
  }
  return points;
}

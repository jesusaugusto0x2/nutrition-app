import type { ConsultationMeasurements } from './consultation-diff.js';
import { toMeasureChartPoints } from './measure-evolution.js';

function consultation(
  date: string,
  measures: Partial<ConsultationMeasurements> = {},
): ConsultationMeasurements {
  return {
    date,
    weightKg: 70,
    heightM: null,
    armCm: null,
    waistCm: null,
    legCm: null,
    hipCm: null,
    ...measures,
  };
}

describe('toMeasureChartPoints', () => {
  it('returns the series oldest first from a newest-first list', () => {
    const points = toMeasureChartPoints(
      [
        consultation('2026-06-02', { waistCm: 85 }),
        consultation('2026-05-05', { waistCm: 87 }),
        consultation('2026-03-10', { waistCm: 92 }),
      ],
      'waistCm',
    );

    expect(points).toEqual([
      { date: '2026-03-10', value: 92 },
      { date: '2026-05-05', value: 87 },
      { date: '2026-06-02', value: 85 },
    ]);
  });

  it('skips consultations that did not record the measurement', () => {
    const points = toMeasureChartPoints(
      [
        consultation('2026-06-02', { hipCm: 100 }),
        consultation('2026-05-05'),
        consultation('2026-03-10', { hipCm: 104 }),
      ],
      'hipCm',
    );

    expect(points).toEqual([
      { date: '2026-03-10', value: 104 },
      { date: '2026-06-02', value: 100 },
    ]);
  });

  it('returns an empty series when no consultation recorded it', () => {
    expect(toMeasureChartPoints([consultation('2026-06-02')], 'armCm')).toEqual(
      [],
    );
  });

  it('keeps every consultation for the weight', () => {
    const points = toMeasureChartPoints(
      [
        consultation('2026-06-02', { weightKg: 66.9 }),
        consultation('2026-03-10', { weightKg: 72.4 }),
      ],
      'weightKg',
    );

    expect(points.map((point) => point.value)).toEqual([72.4, 66.9]);
  });
});

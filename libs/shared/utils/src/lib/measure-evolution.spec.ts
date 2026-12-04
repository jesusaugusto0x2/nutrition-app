import type { ConsultationMeasurements } from './consultation-diff.js';
import {
  summarizeMeasureChanges,
  toMeasureChartPoints,
} from './measure-evolution.js';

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

describe('summarizeMeasureChanges', () => {
  it('compares the first and latest value of each measurement in the card order', () => {
    const summary = summarizeMeasureChanges([
      consultation('2026-06-02', {
        waistCm: 85,
        hipCm: 100,
        armCm: 29,
        legCm: 56,
      }),
      consultation('2026-03-10', {
        waistCm: 92,
        hipCm: 104,
        armCm: 31,
        legCm: 58,
      }),
    ]);

    expect(summary?.since).toBe('2026-03-10');
    expect(summary?.changes.map(({ key, change }) => [key, change])).toEqual([
      ['waistCm', -7],
      ['hipCm', -4],
      ['armCm', -2],
      ['legCm', -2],
    ]);
  });

  it('uses the first and latest consultation that recorded each measurement', () => {
    const summary = summarizeMeasureChanges([
      consultation('2026-06-02', { waistCm: 85, legCm: 56 }),
      consultation('2026-05-05', { waistCm: 87 }),
      consultation('2026-04-07', { legCm: 58.4 }),
      consultation('2026-03-10', { waistCm: 92 }),
    ]);

    const leg = summary?.changes.find((change) => change.key === 'legCm');
    expect(leg).toEqual({
      key: 'legCm',
      first: { date: '2026-04-07', value: 58.4 },
      last: { date: '2026-06-02', value: 56 },
      change: -2.4,
    });
    expect(summary?.since).toBe('2026-03-10');
  });

  it('keeps a single value without a change and leaves out unrecorded measurements', () => {
    const summary = summarizeMeasureChanges([
      consultation('2026-06-02', { armCm: 29 }),
      consultation('2026-03-10'),
    ]);

    expect(summary).toEqual({
      since: '2026-06-02',
      changes: [
        {
          key: 'armCm',
          first: { date: '2026-06-02', value: 29 },
          last: null,
          change: null,
        },
      ],
    });
  });

  it('returns null when no consultation recorded a measurement', () => {
    expect(summarizeMeasureChanges([consultation('2026-06-02')])).toBeNull();
    expect(summarizeMeasureChanges([])).toBeNull();
  });
});

import type { ConsultationMeasurements } from './consultation-diff.js';
import {
  summarizeWeightEvolution,
  toWeightChartPoints,
} from './weight-evolution.js';

function consultation(
  date: string,
  weightKg: number,
  heightM: number | null = null,
): ConsultationMeasurements {
  return {
    date,
    weightKg,
    heightM,
    armCm: null,
    waistCm: null,
    legCm: null,
    hipCm: null,
  };
}

describe('summarizeWeightEvolution', () => {
  it('returns null without consultations', () => {
    expect(summarizeWeightEvolution([])).toBeNull();
  });

  it('uses the first consultation as the baseline for a single record', () => {
    const summary = summarizeWeightEvolution([consultation('2026-03-01', 70)]);

    expect(summary).not.toBeNull();
    expect(summary?.initial.weightKg).toBe(70);
    expect(summary?.current.weightKg).toBe(70);
    expect(summary?.changeKg).toBe(0);
    expect(summary?.changePercent).toBe(0);
  });

  it('summarizes first to last with the change and the percentage', () => {
    // Newest first, as the API returns them.
    const summary = summarizeWeightEvolution([
      consultation('2026-06-01', 64.2),
      consultation('2026-03-01', 70),
    ]);

    expect(summary?.initial.date).toBe('2026-03-01');
    expect(summary?.current.date).toBe('2026-06-01');
    expect(summary?.changeKg).toBe(-5.8);
    expect(summary?.changePercent).toBe(-8.3);
  });

  it('computes each point BMI only when that consultation has a height', () => {
    const summary = summarizeWeightEvolution([
      consultation('2026-06-01', 64.2, null),
      consultation('2026-03-01', 70, 1.65),
    ]);

    expect(summary?.initial.bmi).toBe(25.7);
    expect(summary?.current.bmi).toBeNull();
  });
});

describe('toWeightChartPoints', () => {
  it('returns oldest-first points for the chart', () => {
    const points = toWeightChartPoints([
      { date: '2026-06-01', weightKg: 64.2 },
      { date: '2026-03-01', weightKg: 70 },
    ]);

    expect(points).toEqual([
      { date: '2026-03-01', value: 70 },
      { date: '2026-06-01', value: 64.2 },
    ]);
  });
});

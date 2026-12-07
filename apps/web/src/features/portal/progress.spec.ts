import type { PortalConsultation } from '@nutri/schemas';
import {
  portalChartColumns,
  portalChartPoints,
  portalRecordColumns,
  summarizeHome,
} from './progress';

function consultation(
  date: string,
  values: Partial<PortalConsultation>,
): PortalConsultation {
  return {
    id: `00000000-0000-4000-8000-0000000000${date.slice(5, 7)}`,
    date,
    weightKg: 70,
    heightM: null,
    armCm: null,
    waistCm: null,
    legCm: null,
    hipCm: null,
    ...values,
  };
}

// Most recent first, as the API returns them.
const consultations = [
  consultation('2026-06-02', { weightKg: 66.9 }),
  consultation('2026-04-07', { weightKg: 70.1 }),
  consultation('2026-03-10', { weightKg: 72.4, heightM: 1.62 }),
];

describe('summarizeHome', () => {
  it('summarizes the latest consultation and the total change', () => {
    const summary = summarizeHome(consultations, '2026-06-12');

    expect(summary?.current).toEqual({ date: '2026-06-02', weightKg: 66.9 });
    expect(summary?.totalChange?.changeKg).toBeCloseTo(-5.5);
    expect(summary?.totalChange?.since).toBe('2026-03-10');
    expect(summary?.latest).toEqual({
      date: '2026-06-02',
      daysAgo: 10,
      count: 3,
    });
  });

  it('computes BMI with the latest known height', () => {
    expect(summarizeHome(consultations, '2026-06-12')?.bmi).toBe(25.5);
  });

  it('has no BMI without any height', () => {
    const noHeight = [consultation('2026-06-02', { weightKg: 66.9 })];

    expect(summarizeHome(noHeight, '2026-06-12')?.bmi).toBeNull();
  });

  it('has no total change with a single consultation', () => {
    const [latest] = consultations;

    expect(summarizeHome([latest], '2026-06-02')).toMatchObject({
      totalChange: null,
      latest: { daysAgo: 0, count: 1 },
    });
  });

  it('has nothing to summarize without consultations', () => {
    expect(summarizeHome([], '2026-06-12')).toBeNull();
  });
});

describe('portal columns', () => {
  it('charts and lists height only for minors', () => {
    const keys = (minor: boolean) =>
      portalChartColumns(minor).map((c) => c.key);

    expect(keys(false)).not.toContain('heightM');
    expect(keys(true)).toEqual([
      'weightKg',
      'heightM',
      'waistCm',
      'hipCm',
      'armCm',
      'legCm',
    ]);
    expect(
      portalRecordColumns(true)
        .map((c) => c.key)
        .slice(0, 3),
    ).toEqual(['weightKg', 'heightM', 'bmi']);
    expect(portalRecordColumns(false).map((c) => c.key)).not.toContain(
      'heightM',
    );
  });

  it('charts height oldest first, skipping consultations without it', () => {
    const growing = [
      consultation('2026-06-02', { heightM: 1.34 }),
      consultation('2026-04-07', { heightM: null }),
      consultation('2026-03-10', { heightM: 1.3 }),
    ];

    expect(portalChartPoints(growing, 'heightM')).toEqual([
      { date: '2026-03-10', value: 1.3 },
      { date: '2026-06-02', value: 1.34 },
    ]);
  });
});

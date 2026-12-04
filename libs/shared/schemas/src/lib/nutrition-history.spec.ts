import { upsertNutritionHistorySchema } from './nutrition-history.js';

describe('upsertNutritionHistorySchema', () => {
  it('fills defaults and nulls blank texts', () => {
    expect(
      upsertNutritionHistorySchema.parse({
        historyDate: '2026-03-10',
        clinicalDiagnosis: '   ',
      }),
    ).toEqual({
      historyDate: '2026-03-10',
      clinicalDiagnosis: null,
      antecedents: {},
      otherPathologies: [],
    });
  });

  it('keeps the three antecedent answers apart', () => {
    const parsed = upsertNutritionHistorySchema.parse({
      historyDate: '2026-03-10',
      antecedents: {
        stress: 'yes',
        diabetes: 'no',
        lowBackPain: 'unanswered',
      },
    });

    expect(parsed.antecedents).toEqual({
      stress: 'yes',
      diabetes: 'no',
      lowBackPain: 'unanswered',
    });
  });

  it('rejects an unknown antecedent key', () => {
    expect(
      upsertNutritionHistorySchema.safeParse({
        historyDate: '2026-03-10',
        antecedents: { smoking: 'yes' },
      }).success,
    ).toBe(false);
  });

  it('rejects an answer other than yes, no or unanswered', () => {
    expect(
      upsertNutritionHistorySchema.safeParse({
        historyDate: '2026-03-10',
        antecedents: { stress: true },
      }).success,
    ).toBe(false);
  });

  it('trims other pathologies and rejects duplicates ignoring case', () => {
    expect(
      upsertNutritionHistorySchema.parse({
        historyDate: '2026-03-10',
        otherPathologies: ['  Intolerancia a la lactosa '],
      }).otherPathologies,
    ).toEqual(['Intolerancia a la lactosa']);
    expect(
      upsertNutritionHistorySchema.safeParse({
        historyDate: '2026-03-10',
        otherPathologies: ['Asma', 'asma'],
      }).success,
    ).toBe(false);
  });

  it('rejects a blank pathology', () => {
    expect(
      upsertNutritionHistorySchema.safeParse({
        historyDate: '2026-03-10',
        otherPathologies: ['  '],
      }).success,
    ).toBe(false);
  });

  it('rejects a future history date', () => {
    expect(
      upsertNutritionHistorySchema.safeParse({ historyDate: '2999-01-01' })
        .success,
    ).toBe(false);
  });
});

import {
  createConsultationSchema,
  updateConsultationSchema,
} from './consultations.js';

describe('createConsultationSchema', () => {
  it('requires only date and weight', () => {
    expect(
      createConsultationSchema.safeParse({ date: '2026-01-15', weightKg: 70.5 })
        .success,
    ).toBe(true);
  });

  it.each([0, -1, 501])('rejects weight %s kg', (weightKg) => {
    expect(
      createConsultationSchema.safeParse({ date: '2026-01-15', weightKg })
        .success,
    ).toBe(false);
  });

  it('rejects height given in centimeters instead of meters', () => {
    expect(
      createConsultationSchema.safeParse({
        date: '2026-01-15',
        weightKg: 70,
        heightM: 170,
      }).success,
    ).toBe(false);
  });

  it('rejects a consultation dated in the future', () => {
    expect(
      createConsultationSchema.safeParse({ date: '2999-01-01', weightKg: 70 })
        .success,
    ).toBe(false);
  });

  it.each(['00:00', '09:15', '23:59', null, undefined])(
    'accepts the hour %s',
    (time) => {
      const result = createConsultationSchema.parse({
        date: '2026-01-15',
        weightKg: 70,
        time,
      });
      expect(result.time).toBe(time);
    },
  );

  it.each(['9:15', '24:00', '09:60', '09:15:00', '09:15Z', ''])(
    'rejects the hour «%s»',
    (time) => {
      expect(
        createConsultationSchema.safeParse({
          date: '2026-01-15',
          weightKg: 70,
          time,
        }).success,
      ).toBe(false);
    },
  );

  it('drops a type sent by a client: it is derived', () => {
    expect(
      createConsultationSchema.parse({
        date: '2026-01-15',
        weightKg: 70,
        type: 'first',
      }),
    ).not.toHaveProperty('type');
  });
});

describe('updateConsultationSchema', () => {
  it('keeps weight required so a measurement always stays', () => {
    expect(
      updateConsultationSchema.safeParse({ date: '2026-01-15' }).success,
    ).toBe(false);
  });

  it('accepts the same shape as create', () => {
    expect(
      updateConsultationSchema.safeParse({
        date: '2026-01-15',
        weightKg: 70.5,
        waistCm: 80,
        notes: 'Retuvo líquidos',
      }).success,
    ).toBe(true);
  });

  it.each([0, -1, 501])('rejects weight %s kg', (weightKg) => {
    expect(
      updateConsultationSchema.safeParse({ date: '2026-01-15', weightKg })
        .success,
    ).toBe(false);
  });

  it('rejects a consultation dated in the future', () => {
    expect(
      updateConsultationSchema.safeParse({ date: '2999-01-01', weightKg: 70 })
        .success,
    ).toBe(false);
  });
});

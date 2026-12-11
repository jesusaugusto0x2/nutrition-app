import { updateClinicSettingsSchema } from './clinics.js';

describe('updateClinicSettingsSchema', () => {
  it('accepts an IANA time zone', () => {
    expect(
      updateClinicSettingsSchema.parse({ timeZone: 'America/Bogota' }),
    ).toEqual({ timeZone: 'America/Bogota' });
  });

  it.each([{}, { timeZone: '-05:00' }, { timeZone: 'Bogota' }])(
    'rejects %o',
    (body) => {
      expect(updateClinicSettingsSchema.safeParse(body).success).toBe(false);
    },
  );
});

import { CLINIC_TIME_ZONE, calendarDateIn } from './clinic-date';

describe('calendarDateIn', () => {
  it('is still the previous day in Caracas until 04:00 UTC', () => {
    expect(
      calendarDateIn(CLINIC_TIME_ZONE, new Date('2026-12-05T03:59:59Z')),
    ).toBe('2026-12-04');
  });

  it('turns to the next day in Caracas at 04:00 UTC', () => {
    expect(
      calendarDateIn(CLINIC_TIME_ZONE, new Date('2026-12-05T04:00:00Z')),
    ).toBe('2026-12-05');
  });

  it('pads month and day to two digits', () => {
    expect(calendarDateIn('UTC', new Date('2026-01-02T12:00:00Z'))).toBe(
      '2026-01-02',
    );
  });
});

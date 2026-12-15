import { calendarDateIn, isNotAfterToday, timeOfDayIn } from './calendar.js';

describe('calendarDateIn', () => {
  describe('America/Caracas (UTC−4, no daylight saving)', () => {
    it('is still the previous day until 04:00 UTC', () => {
      expect(
        calendarDateIn('America/Caracas', new Date('2026-12-05T03:59:59Z')),
      ).toBe('2026-12-04');
    });

    it('turns to the next day at 04:00 UTC', () => {
      expect(
        calendarDateIn('America/Caracas', new Date('2026-12-05T04:00:00Z')),
      ).toBe('2026-12-05');
    });
  });

  describe('Pacific/Auckland (ahead of UTC, with daylight saving)', () => {
    it('is already the next day while UTC is still on the previous one', () => {
      // 12:00 UTC on 10 December is 01:00 on the 11th in Auckland (NZDT, +13).
      expect(
        calendarDateIn('Pacific/Auckland', new Date('2026-12-10T12:00:00Z')),
      ).toBe('2026-12-11');
    });

    it('turns at 11:00 UTC in summer (+13) and 12:00 UTC in winter (+12)', () => {
      expect(
        calendarDateIn('Pacific/Auckland', new Date('2026-12-10T10:59:59Z')),
      ).toBe('2026-12-10');
      expect(
        calendarDateIn('Pacific/Auckland', new Date('2026-12-10T11:00:00Z')),
      ).toBe('2026-12-11');
      expect(
        calendarDateIn('Pacific/Auckland', new Date('2026-06-10T11:59:59Z')),
      ).toBe('2026-06-10');
      expect(
        calendarDateIn('Pacific/Auckland', new Date('2026-06-10T12:00:00Z')),
      ).toBe('2026-06-11');
    });
  });

  it('pads month and day to two digits', () => {
    expect(calendarDateIn('UTC', new Date('2026-01-02T12:00:00Z'))).toBe(
      '2026-01-02',
    );
  });
});

describe('timeOfDayIn', () => {
  it('reads the clock of the zone, not UTC', () => {
    expect(
      timeOfDayIn('America/Caracas', new Date('2026-12-11T03:30:00Z')),
    ).toBe('23:30');
  });

  it('writes midnight as 00:00 and pads the hour', () => {
    expect(
      timeOfDayIn('America/Caracas', new Date('2026-12-11T03:59:59Z')),
    ).toBe('23:59');
    expect(
      timeOfDayIn('America/Caracas', new Date('2026-12-11T04:00:00Z')),
    ).toBe('00:00');
    expect(
      timeOfDayIn('America/Caracas', new Date('2026-12-11T13:05:00Z')),
    ).toBe('09:05');
  });

  it('follows daylight saving', () => {
    // Auckland is UTC+13 in December and UTC+12 in June.
    expect(
      timeOfDayIn('Pacific/Auckland', new Date('2026-12-10T20:15:00Z')),
    ).toBe('09:15');
    expect(
      timeOfDayIn('Pacific/Auckland', new Date('2026-06-10T20:15:00Z')),
    ).toBe('08:15');
  });
});

describe('isNotAfterToday', () => {
  it('accepts today and earlier dates', () => {
    expect(isNotAfterToday('2026-12-10', '2026-12-10')).toBe(true);
    expect(isNotAfterToday('2025-12-31', '2026-12-10')).toBe(true);
  });

  it('rejects tomorrow', () => {
    expect(isNotAfterToday('2026-12-11', '2026-12-10')).toBe(false);
  });
});

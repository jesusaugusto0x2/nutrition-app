import { calendarDateIn, isNotAfterToday } from './calendar.js';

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

describe('isNotAfterToday', () => {
  it('accepts today and earlier dates', () => {
    expect(isNotAfterToday('2026-12-10', '2026-12-10')).toBe(true);
    expect(isNotAfterToday('2025-12-31', '2026-12-10')).toBe(true);
  });

  it('rejects tomorrow', () => {
    expect(isNotAfterToday('2026-12-11', '2026-12-10')).toBe(false);
  });
});

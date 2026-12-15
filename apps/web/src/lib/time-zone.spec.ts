import { stubBrowserTimeZone } from '@/features/auth/testing';
import { browserTimeZone, momentIn, todayIn } from './time-zone';

describe('todayIn', () => {
  it("is the clinic's date, not the UTC one", () => {
    // 23:30 on the 10th in Caracas.
    const now = new Date('2026-12-11T03:30:00.000Z');

    expect(todayIn('America/Caracas', now)).toBe('2026-12-10');
    expect(todayIn('Pacific/Auckland', now)).toBe('2026-12-11');
  });
});

describe('momentIn', () => {
  it("gives the clinic's date and hour at the same instant", () => {
    const now = new Date('2026-12-11T03:30:00.000Z');

    expect(momentIn('America/Caracas', now)).toEqual({
      date: '2026-12-10',
      time: '23:30',
    });
    expect(momentIn('Pacific/Auckland', now)).toEqual({
      date: '2026-12-11',
      time: '16:30',
    });
  });
});

describe('browserTimeZone', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('offers an IANA zone', () => {
    stubBrowserTimeZone('America/Bogota');

    expect(browserTimeZone()).toBe('America/Bogota');
  });

  it.each(['Etc/GMT+4', 'Etc/UTC', '-04:00', undefined])(
    'offers nothing when the browser reports %j',
    (timeZone) => {
      stubBrowserTimeZone(timeZone);

      expect(browserTimeZone()).toBeUndefined();
    },
  );
});

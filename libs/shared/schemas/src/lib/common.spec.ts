import {
  latestCalendarDateOnEarth,
  notInFutureAnywhereDateSchema,
  timeZoneSchema,
} from './common.js';

describe('timeZoneSchema', () => {
  it.each([
    'America/Caracas',
    'Pacific/Auckland',
    'America/Argentina/Buenos_Aires',
    'America/Port-au-Prince',
    'UTC',
  ])('accepts %j', (zone) => {
    expect(timeZoneSchema.safeParse(zone).success).toBe(true);
  });

  it.each([
    '+05:00',
    '-04:00',
    'Etc/GMT+4',
    'GMT',
    'utc',
    'america/caracas',
    'Mars/Olympus_Mons',
    '',
    `America/${'A'.repeat(64)}`,
  ])('rejects %j', (zone) => {
    expect(timeZoneSchema.safeParse(zone).success).toBe(false);
  });
});

describe('latestCalendarDateOnEarth', () => {
  it('is already tomorrow in UTC+14 from 10:00 UTC', () => {
    expect(latestCalendarDateOnEarth(new Date('2026-12-10T09:59:59Z'))).toBe(
      '2026-12-10',
    );
    expect(latestCalendarDateOnEarth(new Date('2026-12-10T10:00:00Z'))).toBe(
      '2026-12-11',
    );
  });
});

describe('notInFutureAnywhereDateSchema', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts the date in the zone furthest ahead and rejects the next one', () => {
    vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z') });
    expect(notInFutureAnywhereDateSchema.safeParse('2026-12-11').success).toBe(
      true,
    );
    expect(notInFutureAnywhereDateSchema.safeParse('2026-12-12').success).toBe(
      false,
    );
  });
});

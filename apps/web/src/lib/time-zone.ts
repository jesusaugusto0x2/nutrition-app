import { timeZoneSchema } from '@nutri/schemas';
import { calendarDateIn, timeOfDayIn } from '@nutri/utils';

/**
 * Today's calendar date (`YYYY-MM-DD`) in `timeZone`, a clinic's zone: the
 * same computation as the API, so both agree on «today» whatever the zone of
 * the device. Never derive it from a UTC string or from the device's date
 * (docs/architecture.md, «Time zones and calendar dates»).
 */
export function todayIn(timeZone: string, now = new Date()): string {
  return calendarDateIn(timeZone, now);
}

/** A clinic's date and hour at one instant, both in its zone. */
export interface ClinicMoment {
  date: string;
  time: string;
}

/**
 * «Now» in `timeZone`, a clinic's zone. Both parts come from the same
 * instant, so they agree even across midnight.
 */
export function momentIn(timeZone: string, now = new Date()): ClinicMoment {
  return {
    date: calendarDateIn(timeZone, now),
    time: timeOfDayIn(timeZone, now),
  };
}

/**
 * The browser's zone, offered as the time zone of a new clinic. `undefined`
 * when the API would reject it (some systems report `Etc/GMT+4` or nothing
 * at all): the clinic then gets the default zone, and an odd device setting
 * never blocks creating it.
 */
export function browserTimeZone(): string | undefined {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return timeZoneSchema.safeParse(timeZone).data;
}

/** What a wall clock and calendar in a zone show at an instant. */
export interface ZoneClock {
  /** `YYYY-MM-DD`. */
  date: string;
  /** `HH:MM`, 24 hours. */
  time: string;
  /** Minutes ahead of UTC at that instant, daylight saving included. */
  offsetMinutes: number;
}

// Building a formatter is far slower than using it, and the zone picker
// shows hundreds of zones.
const clockFormatters = new Map<string, Intl.DateTimeFormat>();

function clockFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = clockFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'shortOffset',
    });
    clockFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Date, time and UTC offset in `timeZone` at `now`. */
export function clockIn(timeZone: string, now: Date): ZoneClock {
  const parts = new Map(
    clockFormatter(timeZone)
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  return {
    date: `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`,
    time: `${parts.get('hour')}:${parts.get('minute')}`,
    offsetMinutes: parseOffset(parts.get('timeZoneName') ?? ''),
  };
}

/** `GMT`, `GMT-4` or `GMT+5:30` to minutes. */
function parseOffset(name: string): number {
  const match = /([+-])(\d{1,2})(?::(\d{2}))?$/.exec(name);
  if (!match) {
    return 0;
  }
  const [, sign, hours, minutes = '0'] = match;
  const total = Number(hours) * 60 + Number(minutes);
  return sign === '-' ? -total : total;
}

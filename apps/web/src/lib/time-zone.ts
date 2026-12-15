import { timeZoneSchema } from '@nutri/schemas';
import { calendarDateIn } from '@nutri/utils';

/**
 * Today's calendar date (`YYYY-MM-DD`) in `timeZone`, a clinic's zone: the
 * same computation as the API, so both agree on «today» whatever the zone of
 * the device. Never derive it from a UTC string or from the device's date
 * (docs/architecture.md, «Time zones and calendar dates»).
 */
export function todayIn(timeZone: string, now = new Date()): string {
  return calendarDateIn(timeZone, now);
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

import { z } from 'zod';

export const idSchema = z.uuid();

/** Calendar date as `YYYY-MM-DD` (no time, no timezone). */
export const isoDateSchema = z.iso.date();

/**
 * Time of day as `HH:MM`, 24 hours, with no seconds and no time zone: a
 * clinic-local hour somebody wrote down.
 */
export const timeOfDaySchema = z.iso.time({ precision: -1 });

/** Instant in time as an ISO 8601 UTC string, e.g. `2026-01-31T12:00:00.000Z`. */
export const isoDateTimeSchema = z.iso.datetime();

export const timestampsSchema = z.object({
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Zone used for a clinic created without one, and for every clinic that
 * existed before clinics had a zone (docs/architecture.md, «Time zones and
 * calendar dates»).
 */
export const DEFAULT_CLINIC_TIME_ZONE = 'America/Caracas';

const IANA_ZONE_NAME = /^[A-Z][A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){1,2}$/;

function isSupportedTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * An IANA time zone name such as `America/Caracas`, or `UTC`. Offsets
 * (`+05:00`) and the `Etc/GMT±N` zones are rejected: they ignore daylight
 * saving, and `Etc/GMT+4` means UTC−4, an easy mistake. The zone must also
 * be one `Intl` knows, which holds in Node and in every current browser.
 */
export const timeZoneSchema = z
  .string()
  .max(64)
  .refine(
    (value) =>
      (value === 'UTC' ||
        (IANA_ZONE_NAME.test(value) && !value.startsWith('Etc/'))) &&
      isSupportedTimeZone(value),
    { error: 'Unknown time zone' },
  );

/** UTC+14 (Kiribati) is the furthest ahead any zone is. */
const MAX_UTC_OFFSET_MS = 14 * 60 * 60 * 1000;

/**
 * The latest calendar date anywhere on Earth at `now` (`YYYY-MM-DD`): the
 * date in UTC+14. No clinic's «today» can be after it, whatever its zone.
 */
export function latestCalendarDateOnEarth(now: Date = new Date()): string {
  return new Date(now.getTime() + MAX_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * A calendar date not after today in any time zone. This is only the
 * zone-free bound a shared schema can check; the exact rule («not after the
 * clinic's today») needs the clinic's zone, so the API services and the web
 * forms apply it (`isNotAfterToday` in `@nutri/utils`).
 */
export const notInFutureAnywhereDateSchema = isoDateSchema.refine(
  (value) => value <= latestCalendarDateOnEarth(),
  { error: 'Date cannot be in the future' },
);

/** Optional free text that is stored as NULL when omitted or blank. */
export function optionalTextSchema(maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();
}

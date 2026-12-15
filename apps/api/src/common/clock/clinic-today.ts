import { calendarDateIn, isNotAfterToday } from '@nutri/utils';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError, type core } from 'zod';
import type { Clock } from './clock';

/**
 * The clinic's «today» (`YYYY-MM-DD`): the calendar date in its time zone at
 * the clock's current instant (docs/architecture.md, «Time zones and
 * calendar dates»). Never compute «today» in UTC.
 */
export function clinicToday(clock: Clock, timeZone: string): string {
  return calendarDateIn(timeZone, clock.now());
}

/**
 * A rule the shared schema cannot check (it needs the clinic or the
 * patient), answered exactly like a schema error: 400 `VALIDATION_ERROR`
 * with the field in `details[].path`.
 */
export function validationError(
  path: core.$ZodIssue['path'],
  message: string,
): ZodValidationException {
  return new ZodValidationException(
    new ZodError([{ code: 'custom', path, message, input: undefined }]),
  );
}

/**
 * The exact «not in the future» rule for a calendar date: not after the
 * clinic's today. The shared schemas only bound dates by the zone furthest
 * ahead (`notInFutureAnywhereDateSchema`), so services call this for every
 * date that has the rule. Same message as the schema's.
 */
export function assertNotAfterClinicToday(
  date: string,
  today: string,
  path: core.$ZodIssue['path'],
): void {
  if (!isNotAfterToday(date, today)) {
    throw validationError(path, 'Date cannot be in the future');
  }
}

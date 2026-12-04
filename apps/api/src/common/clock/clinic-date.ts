/**
 * The time zone that defines a clinic's calendar day. Clinics have no time
 * zone of their own yet and every clinic is in Venezuela, so «today» is the
 * date in Caracas (UTC−4 all year, no daylight saving). When clinics in other
 * zones arrive, this becomes a column on `clinics` (docs/patients.md, «Home
 * data»).
 */
export const CLINIC_TIME_ZONE = 'America/Caracas';

/** The calendar date (`YYYY-MM-DD`) that `instant` falls on in `timeZone`. */
export function calendarDateIn(timeZone: string, instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * The calendar date (`YYYY-MM-DD`) that `instant` falls on in `timeZone`
 * (an IANA name). A clinic's «today» is `calendarDateIn(clinic.timeZone,
 * now)`; daylight saving is handled by `Intl` (docs/architecture.md, «Time
 * zones and calendar dates»).
 */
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

/**
 * The time of day (`HH:MM`, 24 hours) that `instant` shows on a clock in
 * `timeZone`: a clinic's «now», to pre-fill a consultation's hour.
 */
export function timeOfDayIn(timeZone: string, instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value;
  return `${part('hour')}:${part('minute')}`;
}

/**
 * The «not in the future» rule for calendar dates: `date` is not after
 * `today`, the clinic's today. Both are `YYYY-MM-DD`, so the comparison is
 * plain string order.
 */
export function isNotAfterToday(date: string, today: string): boolean {
  return date <= today;
}

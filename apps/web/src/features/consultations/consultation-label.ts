import type { Consultation } from '@nutri/schemas';
import { t } from '@/i18n';
import { formatTime } from '@/lib/format';

/** «09:15 · Control», or just «Control» when no hour was recorded. */
export function timeAndType({
  time,
  type,
}: Pick<Consultation, 'time' | 'type'>): string {
  const label = t.consultations.types[type];
  return time === null ? label : `${formatTime(time)} · ${label}`;
}

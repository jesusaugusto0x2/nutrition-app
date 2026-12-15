import type { Consultation } from '@nutri/schemas';
import { isNotAfterToday } from '@nutri/utils';
import { formatDate, formatQuantity, formatTime } from '@/lib/format';
import {
  parseDateInput,
  parseDecimalInput,
  parseHeightInput,
  parseTimeInput,
} from '@/lib/parse';
import type { ZoneClock } from '@/lib/time-zone';
import type { MeasureKey } from './measurements';

/** Text typed while correcting a record, one entry per editable field. */
export type RecordDraft = Record<'date' | MeasureKey, string>;

/** Corrected values, ready to send. Empty measurements become `null`. */
export interface RecordValues {
  date: string;
  weightKg: number;
  armCm: number | null;
  waistCm: number | null;
  legCm: number | null;
  hipCm: number | null;
}

/** Draft pre-filled with a record, formatted as the user reads it. */
export function draftFrom(
  consultation: Pick<
    Consultation,
    'date' | 'weightKg' | 'armCm' | 'waistCm' | 'legCm' | 'hipCm'
  >,
): RecordDraft {
  const length = (value: number | null) =>
    value === null ? '' : formatQuantity(value, 'length');
  return {
    date: formatDate(consultation.date),
    weightKg: formatQuantity(consultation.weightKg, 'weight'),
    armCm: length(consultation.armCm),
    waistCm: length(consultation.waistCm),
    legCm: length(consultation.legCm),
    hipCm: length(consultation.hipCm),
  };
}

/**
 * Values of a draft, or `null` while it cannot be saved: the date and a
 * positive weight are required, and filled measurements must be numbers.
 */
export function readDraft(draft: RecordDraft): RecordValues | null {
  const date = parseDateInput(draft.date);
  const weightKg = parseDecimalInput(draft.weightKg);
  if (date === null || weightKg === null || weightKg <= 0) {
    return null;
  }

  const lengths = {} as Pick<RecordValues, Exclude<MeasureKey, 'weightKg'>>;
  for (const key of ['armCm', 'waistCm', 'legCm', 'hipCm'] as const) {
    if (draft[key].trim() === '') {
      lengths[key] = null;
      continue;
    }
    const value = parseDecimalInput(draft[key]);
    if (value === null || value <= 0) {
      return null;
    }
    lengths[key] = value;
  }

  return { date, weightKg, ...lengths };
}

/**
 * Text typed in the full consultation form (the new/edit pages): every
 * record field plus the hour, height and notes, one string per input.
 */
export type ConsultationFormDraft = Record<
  'date' | 'time' | 'heightM' | 'notes' | MeasureKey,
  string
>;

/** Values of the full form, ready to send. Empty fields become `null`. */
export interface ConsultationFormValues {
  date: string;
  time: string | null;
  weightKg: number;
  heightM: number | null;
  armCm: number | null;
  waistCm: number | null;
  legCm: number | null;
  hipCm: number | null;
  notes: string | null;
}

/** Draft for a new consultation at `now`, the clinic's date and hour. */
export function emptyConsultationFormDraft(
  now: Pick<ZoneClock, 'date' | 'time'>,
): ConsultationFormDraft {
  return {
    date: formatDate(now.date),
    time: formatTime(now.time),
    weightKg: '',
    heightM: '',
    armCm: '',
    waistCm: '',
    legCm: '',
    hipCm: '',
    notes: '',
  };
}

/** Draft pre-filled with a consultation, formatted as the user reads it. */
export function consultationFormDraftFrom(
  consultation: Consultation,
): ConsultationFormDraft {
  return {
    ...draftFrom(consultation),
    time: consultation.time === null ? '' : formatTime(consultation.time),
    heightM:
      consultation.heightM === null
        ? ''
        : formatQuantity(consultation.heightM, 'height'),
    notes: consultation.notes ?? '',
  };
}

/**
 * Per-field parses of a form draft, without the all-or-nothing rule: the
 * live diffs read each measurement as it is typed.
 */
export interface ConsultationFormMeasures {
  date: string | null;
  weightKg: number | null;
  heightM: number | null;
  armCm: number | null;
  waistCm: number | null;
  legCm: number | null;
  hipCm: number | null;
}

export function readConsultationFormMeasures(
  draft: ConsultationFormDraft,
): ConsultationFormMeasures {
  const length = (text: string) =>
    text.trim() === '' ? null : parseDecimalInput(text);
  return {
    date: parseDateInput(draft.date),
    weightKg: parseDecimalInput(draft.weightKg),
    heightM:
      draft.heightM.trim() === '' ? null : parseHeightInput(draft.heightM),
    armCm: length(draft.armCm),
    waistCm: length(draft.waistCm),
    legCm: length(draft.legCm),
    hipCm: length(draft.hipCm),
  };
}

/**
 * Values of a full form draft, or `null` while it cannot be saved: a valid
 * date not after the clinic's `today` and a positive weight are required,
 * filled measurements must be positive numbers, the height a plausible one
 * and the hour, if any, readable.
 */
export function readConsultationFormDraft(
  draft: ConsultationFormDraft,
  today: string,
): ConsultationFormValues | null {
  const record = readDraft(draft);
  if (record === null || !isNotAfterToday(record.date, today)) {
    return null;
  }
  const heightM =
    draft.heightM.trim() === '' ? null : parseHeightInput(draft.heightM);
  if (draft.heightM.trim() !== '' && heightM === null) {
    return null;
  }
  if (isTimeUnreadable(draft.time)) {
    return null;
  }
  const notes = draft.notes.trim();
  return {
    ...record,
    time: parseTimeInput(draft.time),
    heightM,
    notes: notes === '' ? null : notes,
  };
}

/** Something was typed as the hour, but it is not one. */
export function isTimeUnreadable(text: string): boolean {
  return text.trim() !== '' && parseTimeInput(text) === null;
}

/**
 * Whether a consultation at `current` comes after `previous` in the API's
 * order: by date, then hour, one without an hour being the last of its day
 * (docs/patients.md, «Consultation hour and type»).
 */
export function comesAfter(
  current: Pick<Consultation, 'date' | 'time'>,
  previous: Pick<Consultation, 'date' | 'time'>,
): boolean {
  const key = ({ date, time }: Pick<Consultation, 'date' | 'time'>) =>
    `${date} ${time ?? '24:00'}`;
  return key(current) >= key(previous);
}

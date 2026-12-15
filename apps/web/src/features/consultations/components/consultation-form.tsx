import type { Consultation } from '@nutri/schemas';
import { diffConsultations, isNotAfterToday } from '@nutri/utils';
import { Link, useNavigate } from '@tanstack/react-router';
import { TrashIcon } from 'lucide-react';
import { type ChangeEvent, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/components/ui/notice';
import { Textarea } from '@/components/ui/textarea';
import { UnitInput } from '@/components/ui/unit-input';
import { useClinicTimeZone } from '@/features/auth/use-clinic-today';
import { t } from '@/i18n';
import {
  formatDate,
  formatQuantityWithUnit,
  formatTime,
  type Quantity,
} from '@/lib/format';
import { parseDateInput, parseDecimalInput, parseTimeInput } from '@/lib/parse';
import { momentIn, todayIn } from '@/lib/time-zone';
import {
  useCreateConsultation,
  useDeleteConsultation,
  useUpdateConsultation,
} from '../api';
import {
  comesAfter,
  type ConsultationFormDraft,
  consultationFormDraftFrom,
  emptyConsultationFormDraft,
  isTimeUnreadable,
  readConsultationFormDraft,
  readConsultationFormMeasures,
} from '../record-draft';
import { ChangeText } from './change-text';

interface ConsultationFormProps {
  patientId: string;
  /** Edit mode when present. */
  consultation?: Consultation;
  /** The consultation before this one: hints and live diffs against it. */
  previous?: Consultation;
}

/**
 * New and edit consultation (spec §9.4): date defaults to the clinic's
 * today and cannot be after it, the hour is optional and starts as the
 * clinic's now, every measure shows the previous value and a live diff while
 * typing, and saving stays disabled until at least the weight is filled.
 * Both modes navigate back to the profile with the saved notice. Edit mode
 * also offers «Eliminar consulta» behind a confirmation.
 */
export function ConsultationForm({
  patientId,
  consultation,
  previous,
}: ConsultationFormProps) {
  const editing = consultation !== undefined;
  const navigate = useNavigate();
  const timeZone = useClinicTimeZone();
  const today = todayIn(timeZone);
  const createConsultation = useCreateConsultation(patientId);
  const updateConsultation = useUpdateConsultation(
    patientId,
    consultation?.id ?? '',
  );
  const deleteConsultation = useDeleteConsultation(
    patientId,
    consultation?.id ?? '',
  );
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  // The moment offered as the date and hour of a new consultation.
  const [now, setNow] = useState(() => momentIn(timeZone));
  const [typed, setTyped] = useState<ConsultationFormDraft>(() =>
    consultation
      ? consultationFormDraftFrom(consultation)
      : emptyConsultationFormDraft(now),
  );
  // Until the user types an hour, it follows the date: «now» is only true
  // for the day it was taken, so another date leaves the hour empty.
  const [timeTyped, setTimeTyped] = useState(editing);
  const [timeLeft, setTimeLeft] = useState(false);
  const typedDate = parseDateInput(typed.date);
  const offeredTime =
    typedDate === null || typedDate === now.date ? formatTime(now.time) : '';
  const draft = timeTyped ? typed : { ...typed, time: offeredTime };

  const set =
    (key: keyof ConsultationFormDraft) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setTyped((current) => ({ ...current, [key]: event.target.value }));

  const setTime = (time: string) => {
    setTimeTyped(true);
    setTyped((current) => ({ ...current, time }));
  };

  const resetToToday = () => {
    const current = momentIn(timeZone);
    setNow(current);
    setTyped((draft) => ({ ...draft, date: formatDate(current.date) }));
  };

  // Live diff against the previous consultation, only once the draft has a
  // usable date and weight and still comes after it (diffConsultations
  // throws on a negative span).
  const measures = readConsultationFormMeasures(draft);
  const diff =
    previous &&
    measures.date !== null &&
    measures.weightKg !== null &&
    comesAfter(
      { date: measures.date, time: parseTimeInput(draft.time) },
      previous,
    )
      ? diffConsultations(previous, {
          date: measures.date,
          weightKg: measures.weightKg,
          heightM: measures.heightM,
          armCm: measures.armCm,
          waistCm: measures.waistCm,
          legCm: measures.legCm,
          hipCm: measures.hipCm,
        })
      : null;

  const values = readConsultationFormDraft(draft, today);
  const dateInFuture =
    measures.date !== null && !isNotAfterToday(measures.date, today);
  const timeInvalid = timeLeft && isTimeUnreadable(draft.time);
  const weight = parseDecimalInput(draft.weightKg);
  const weightMissing = weight === null || weight <= 0;

  const previousHint = (value: number | null, quantity: Quantity) =>
    value === null
      ? undefined
      : t.consultations.previous(formatQuantityWithUnit(value, quantity));

  const liveDiff = (
    change: number | null,
    quantity: Quantity,
    withDays = false,
  ) =>
    change === null ? undefined : (
      <span>
        <ChangeText change={change} quantity={quantity} />
        {withDays && diff && (
          <span className="text-muted-foreground">
            {' '}
            {t.consultations.sincePrevious(diff.days)}
          </span>
        )}
      </span>
    );

  const onSubmit = async () => {
    if (values === null) {
      return;
    }
    setFailure(null);
    try {
      if (editing) {
        await updateConsultation.mutateAsync(values);
      } else {
        await createConsultation.mutateAsync(values);
      }
      void navigate({
        to: '/patients/$patientId',
        params: { patientId },
        state: { notice: 'consultation-saved' },
      });
    } catch {
      setFailure(t.consultations.saveFailed);
    }
  };

  const onDelete = async () => {
    setDeleteFailed(false);
    try {
      // Resolves after the refetches, so the profile opens without it.
      await deleteConsultation.mutateAsync();
      void navigate({
        to: '/patients/$patientId',
        params: { patientId },
        state: { notice: 'consultation-deleted' },
      });
    } catch {
      setConfirmingDelete(false);
      setDeleteFailed(true);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit();
      }}
      className="flex flex-col gap-[18px]"
    >
      {failure && <FormAlert title={t.common.errorTitle}>{failure}</FormAlert>}

      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-start gap-3 sm:grid-cols-2 sm:gap-[18px]">
        <FormField
          label={t.consultations.date}
          error={dateInFuture ? t.consultations.dateFuture : undefined}
        >
          {(controlProps) => (
            <div className="flex items-center gap-3">
              <Input
                {...controlProps}
                size="lg"
                inputMode="numeric"
                placeholder={t.forms.datePlaceholder}
                value={draft.date}
                onChange={set('date')}
              />
              <Button variant="secondary" size="sm" onClick={resetToToday}>
                {t.consultations.today}
              </Button>
            </div>
          )}
        </FormField>

        <FormField
          label={t.consultations.time}
          hint={t.consultations.timeOptional}
          error={timeInvalid ? t.consultations.timeInvalid : undefined}
        >
          {(controlProps) => (
            <Input
              {...controlProps}
              size="lg"
              inputMode="numeric"
              placeholder={t.consultations.timePlaceholder}
              value={draft.time}
              onChange={(event) => {
                setTimeLeft(false);
                setTime(event.target.value);
              }}
              onBlur={() => {
                setTimeLeft(true);
                const time = parseTimeInput(draft.time);
                // Shows how «915» was read, without claiming an offered hour.
                if (timeTyped && time !== null) {
                  setTime(formatTime(time));
                }
              }}
            />
          )}
        </FormField>
      </div>

      <FormField
        label={t.consultations.weight}
        hint={previousHint(previous?.weightKg ?? null, 'weight')}
        description={liveDiff(diff?.weightKg ?? null, 'weight', true)}
      >
        {(controlProps) => (
          <UnitInput
            {...controlProps}
            variant="featured"
            unit={t.units.kilograms}
            placeholder="0,0"
            value={draft.weightKg}
            onChange={set('weightKg')}
          />
        )}
      </FormField>

      <FormField
        label={t.consultations.height}
        hint={previousHint(previous?.heightM ?? null, 'height')}
      >
        {(controlProps) => (
          <UnitInput
            {...controlProps}
            unit={t.units.meters}
            placeholder="0,00"
            value={draft.heightM}
            onChange={set('heightM')}
          />
        )}
      </FormField>

      <div className="grid gap-[18px] sm:grid-cols-2">
        {(
          [
            ['armCm', t.consultations.arm, previous?.armCm ?? null],
            ['waistCm', t.consultations.waist, previous?.waistCm ?? null],
            ['legCm', t.consultations.leg, previous?.legCm ?? null],
            ['hipCm', t.consultations.hip, previous?.hipCm ?? null],
          ] as const
        ).map(([key, label, previousValue]) => (
          <FormField
            key={key}
            label={label}
            hint={previousHint(previousValue, 'length')}
            description={liveDiff(diff?.[key] ?? null, 'length')}
          >
            {(controlProps) => (
              <UnitInput
                {...controlProps}
                variant="measure"
                unit={t.units.centimeters}
                placeholder="0"
                value={draft[key]}
                onChange={set(key)}
              />
            )}
          </FormField>
        ))}
      </div>

      <FormField label={t.consultations.notes}>
        {(controlProps) => (
          <Textarea
            {...controlProps}
            value={draft.notes}
            onChange={set('notes')}
          />
        )}
      </FormField>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={values === null}>
            {t.consultations.saveConsultation}
          </Button>
          <Link
            to="/patients/$patientId"
            params={{ patientId }}
            className={buttonVariants({ variant: 'secondary', size: 'lg' })}
          >
            {t.consultations.cancel}
          </Link>
        </div>
        {weightMissing && (
          <p className="m-0 text-meta text-muted-foreground">
            {t.consultations.weightRequired}
          </p>
        )}
      </div>

      {consultation && (
        <div className="flex flex-col gap-3 border-t pt-6">
          {deleteFailed && (
            <FormAlert title={t.common.errorTitle}>
              {t.consultations.deleteFailed}
            </FormAlert>
          )}
          <div>
            <Button
              variant="danger"
              size="lg"
              onClick={() => setConfirmingDelete(true)}
            >
              <TrashIcon aria-hidden />
              {t.consultations.delete}
            </Button>
          </div>
          <ConfirmDialog
            open={confirmingDelete}
            onOpenChange={setConfirmingDelete}
            title={t.consultations.deleteTitle(formatDate(consultation.date))}
            confirmLabel={t.consultations.delete}
            cancelLabel={t.consultations.cancel}
            busy={deleteConsultation.isPending}
            onConfirm={() => void onDelete()}
          >
            {t.consultations.deleteDescription}
          </ConfirmDialog>
        </div>
      )}
    </form>
  );
}

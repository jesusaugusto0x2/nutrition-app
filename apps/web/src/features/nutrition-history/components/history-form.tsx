import { zodResolver } from '@hookform/resolvers/zod';
import type { NutritionHistory, Patient } from '@nutri/schemas';
import {
  OTHER_PATHOLOGIES_MAX,
  NUTRITION_HISTORY_DIAGNOSIS_MAX_LENGTH,
  NUTRITION_HISTORY_GUIDE_MAX_LENGTH,
  NUTRITION_HISTORY_OBSERVATIONS_MAX_LENGTH,
  OTHER_PATHOLOGY_MAX_LENGTH,
} from '@nutri/schemas';
import { ANTECEDENT_KEYS } from '@nutri/schemas';
import { calculateAge, calculateBmi, isMinor } from '@nutri/utils';
import { CheckIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ComputedValue } from '@/components/ui/computed-value';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { FormAlert, SuccessNotice } from '@/components/ui/notice';
import { SaveBar } from '@/components/ui/save-bar';
import { Textarea } from '@/components/ui/textarea';
import { UnitInput } from '@/components/ui/unit-input';
import { YesNoField } from '@/components/ui/yes-no-field';
import {
  useClinicTimeZone,
  useClinicToday,
} from '@/features/auth/use-clinic-today';
import { BmiResult } from '@/features/consultations/components/bmi-result';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import {
  parseDateInput,
  parseDecimalInput,
  parseHeightInput,
} from '@/lib/parse';
import { useSaveNutritionHistory } from '../api';
import {
  answersToSend,
  countAnswers,
  historyFormDefaults,
  historyFormSchema,
  type HistoryFormValues,
  pathologyProblem,
  visibleAntecedents,
} from '../history-form-schema';

const FORM_ID = 'nutrition-history-form';

/**
 * Historia nutricional (§9.3): one editable history per patient. Personal
 * data stays the patient's (shown, edited with «Editar» in the profile);
 * the form holds the history date, initial weight and height with live
 * BMI, diagnoses, tri-state antecedents (only those that apply by sex and
 * age on the history date), other pathologies and observations. Saving
 * replaces the whole history and keeps the user on the tab.
 */
export function HistoryForm({
  patient,
  history,
}: {
  patient: Patient;
  history: NutritionHistory | null;
}) {
  const save = useSaveNutritionHistory(patient.id);
  const timeZone = useClinicTimeZone();
  const today = useClinicToday();
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(historyFormSchema(patient, timeZone)),
    defaultValues: historyFormDefaults(history, today),
  });
  const ids = { historyDate: useId(), weight: useId(), height: useId() };

  const [historyDateText, weightText, heightText, answers] = useWatch({
    control,
    name: ['historyDate', 'weightKg', 'heightM', 'antecedents'],
  });
  const applicable = visibleAntecedents(patient, historyDateText, today);
  const hidden = ANTECEDENT_KEYS.filter((key) => !applicable.includes(key));
  const counts = countAnswers(answers ?? {}, applicable);

  const historyDate = parseDateInput(historyDateText);
  const onDate =
    historyDate !== null && historyDate >= patient.birthDate
      ? historyDate
      : null;
  const weight = parseDecimalInput(weightText);
  const height = parseHeightInput(heightText);
  const bmi =
    weight !== null && weight > 0 && height !== null && height > 0
      ? calculateBmi(weight, height)
      : null;

  const onSubmit = async (values: HistoryFormValues) => {
    setFailure(null);
    setSaved(false);
    try {
      await save.mutateAsync({
        ...values,
        antecedents: answersToSend(values.antecedents, applicable),
      });
      setSaved(true);
    } catch {
      setFailure(t.nutritionHistory.saveFailed);
    }
  };

  const savedNotice = saved && !failure ? t.nutritionHistory.saved : null;

  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      onChange={() => setSaved(false)}
      className="flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="m-0 text-meta text-muted-foreground">
          {history
            ? t.nutritionHistory.intro(formatDate(history.historyDate))
            : t.nutritionHistory.introEmpty}
        </p>
        <Button
          type="submit"
          size="lg"
          disabled={save.isPending}
          className="hidden md:inline-flex"
        >
          <CheckIcon aria-hidden strokeWidth={2.6} />
          {t.nutritionHistory.save}
        </Button>
      </div>

      {failure && <FormAlert title={t.common.errorTitle}>{failure}</FormAlert>}
      {savedNotice && (
        <SuccessNotice className="hidden md:flex">{savedNotice}</SuccessNotice>
      )}

      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title={t.nutritionHistory.personal.title}>
          <div className="grid gap-4 md:grid-cols-3">
            <Controller
              name="historyDate"
              control={control}
              render={({ field, fieldState }) => (
                <FormField
                  id={ids.historyDate}
                  label={t.nutritionHistory.personal.historyDate}
                  error={
                    fieldState.error && t.nutritionHistory.errors.historyDate
                  }
                >
                  {(controlProps) => (
                    <Input
                      {...controlProps}
                      {...field}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder={t.forms.datePlaceholder}
                    />
                  )}
                </FormField>
              )}
            />
            <ComputedValue
              label={t.nutritionHistory.personal.age}
              htmlFor={ids.historyDate}
              value={
                onDate
                  ? t.patients.age(calculateAge(patient.birthDate, onDate))
                  : null
              }
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-base font-bold">
                {t.nutritionHistory.personal.sex}
              </span>
              <span className="flex h-14 items-center rounded-field bg-background px-4 text-lg font-bold md:h-13">
                {t.patients.sex[patient.sex]}
              </span>
            </div>
          </div>
          <p className="m-0 text-meta text-muted-foreground">
            {t.nutritionHistory.personal.editHint}
          </p>
        </Section>

        <Section title={t.nutritionHistory.weightHeight.title}>
          <div className="grid grid-cols-2 gap-3">
            <Controller
              name="weightKg"
              control={control}
              render={({ field, fieldState }) => (
                <FormField
                  id={ids.weight}
                  label={t.nutritionHistory.weightHeight.weight}
                  error={fieldState.error && t.nutritionHistory.errors.weight}
                >
                  {(controlProps) => (
                    <UnitInput
                      {...controlProps}
                      {...field}
                      unit={t.units.kilograms}
                    />
                  )}
                </FormField>
              )}
            />
            <Controller
              name="heightM"
              control={control}
              render={({ field, fieldState }) => (
                <FormField
                  id={ids.height}
                  label={t.nutritionHistory.weightHeight.height}
                  error={fieldState.error && t.nutritionHistory.errors.height}
                >
                  {(controlProps) => (
                    <UnitInput
                      {...controlProps}
                      {...field}
                      unit={t.units.meters}
                    />
                  )}
                </FormField>
              )}
            />
          </div>
          <BmiResult
            bmi={bmi}
            minor={isMinor(patient.birthDate, onDate ?? today)}
            htmlFor={`${ids.weight} ${ids.height}`}
          />
          <Controller
            name="guide"
            control={control}
            render={({ field }) => (
              <FormField label={t.nutritionHistory.weightHeight.guide}>
                {(controlProps) => (
                  <Input
                    {...controlProps}
                    {...field}
                    value={field.value ?? ''}
                    maxLength={NUTRITION_HISTORY_GUIDE_MAX_LENGTH}
                    placeholder={
                      t.nutritionHistory.weightHeight.guidePlaceholder
                    }
                  />
                )}
              </FormField>
            )}
          />
        </Section>
      </div>

      <Section title={t.nutritionHistory.diagnosis.title}>
        <div className="grid gap-5 md:grid-cols-2">
          {(['clinicalDiagnosis', 'nutritionalDiagnosis'] as const).map(
            (name) => (
              <Controller
                key={name}
                name={name}
                control={control}
                render={({ field }) => (
                  <FormField
                    label={
                      name === 'clinicalDiagnosis'
                        ? t.nutritionHistory.diagnosis.clinical
                        : t.nutritionHistory.diagnosis.nutritional
                    }
                  >
                    {(controlProps) => (
                      <Textarea
                        {...controlProps}
                        {...field}
                        value={field.value ?? ''}
                        maxLength={NUTRITION_HISTORY_DIAGNOSIS_MAX_LENGTH}
                      />
                    )}
                  </FormField>
                )}
              />
            ),
          )}
        </div>
      </Section>

      <Section
        title={t.nutritionHistory.antecedents.title}
        aside={
          <span className="font-bold text-primary">
            {t.nutritionHistory.antecedents.counter(
              counts.answered,
              counts.unanswered,
            )}
          </span>
        }
      >
        <p className="m-0 text-meta text-muted-foreground">
          {t.nutritionHistory.antecedents.hint}
        </p>
        <Controller
          name="antecedents"
          control={control}
          render={({ field }) => (
            <div className="grid md:grid-cols-2 md:gap-x-10">
              {applicable.map((key) => {
                const answer = field.value?.[key];
                return (
                  <YesNoField
                    key={key}
                    className="border-t border-divider"
                    label={t.nutritionHistory.antecedents.labels[key]}
                    value={answer === 'yes' || answer === 'no' ? answer : null}
                    onChange={(value) => {
                      field.onChange({
                        ...field.value,
                        [key]: value ?? 'unanswered',
                      });
                      setSaved(false);
                    }}
                  />
                );
              })}
            </div>
          )}
        />
        {hidden.length > 0 && (
          <p className="m-0 rounded-button bg-background px-4 py-3 text-meta text-muted-foreground">
            {t.nutritionHistory.antecedents.hidden(
              hidden
                .map((key) => `«${t.nutritionHistory.antecedents.labels[key]}»`)
                .join(', '),
            )}
          </p>
        )}

        <div className="flex flex-col gap-2.5 border-t border-divider pt-3.5">
          <div>
            <h3 className="m-0 font-bold">
              {t.nutritionHistory.otherPathologies.title}
            </h3>
            <p className="m-0 text-meta text-muted-foreground">
              {t.nutritionHistory.otherPathologies.hint}
            </p>
          </div>
          <Controller
            name="otherPathologies"
            control={control}
            render={({ field }) => (
              <OtherPathologies
                value={field.value ?? []}
                onChange={(next) => {
                  field.onChange(next);
                  setSaved(false);
                }}
              />
            )}
          />
        </div>
      </Section>

      <Section title={t.nutritionHistory.observations}>
        <Controller
          name="observations"
          control={control}
          render={({ field }) => (
            <Textarea
              {...field}
              value={field.value ?? ''}
              aria-label={t.nutritionHistory.observations}
              maxLength={NUTRITION_HISTORY_OBSERVATIONS_MAX_LENGTH}
              className="min-h-30"
            />
          )}
        />
      </Section>

      <div className="hidden justify-end md:flex">
        <Button type="submit" size="lg" disabled={save.isPending}>
          <CheckIcon aria-hidden strokeWidth={2.6} />
          {t.nutritionHistory.save}
        </Button>
      </div>
      <SaveBar
        form={FORM_ID}
        label={t.nutritionHistory.save}
        saved={savedNotice}
        className="-mx-5 md:hidden"
      />
    </form>
  );
}

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-card border bg-surface px-6 py-5.5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={titleId} className="m-0 text-section font-bold">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Added pathologies with «Quitar», then «Agregar otra patología». */
function OtherPathologies({
  value,
  onChange,
}: {
  value: readonly string[];
  onChange: (next: string[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const { otherPathologies: texts } = t.nutritionHistory;

  const add = () => {
    const issue = pathologyProblem(name, value);
    if (issue === 'blank') {
      return;
    }
    if (issue) {
      setProblem(
        issue === 'duplicate'
          ? texts.duplicate
          : texts.limit(OTHER_PATHOLOGIES_MAX),
      );
      return;
    }
    onChange([...value, name.trim()]);
    setName('');
    setProblem(null);
    setAdding(false);
  };

  return (
    <div className="flex flex-col gap-2.5">
      {value.length > 0 && (
        <ul className="m-0 flex list-none flex-col divide-y divide-divider p-0">
          {value.map((item) => (
            <li
              key={item}
              className="flex min-h-touch items-center justify-between gap-3 py-1.5"
            >
              <span className="font-bold">{item}</span>
              <Button
                variant="text"
                size="sm"
                aria-label={texts.remove(item)}
                onClick={() =>
                  onChange(value.filter((other) => other !== item))
                }
              >
                <Trash2Icon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className="flex flex-col gap-2 md:flex-row md:items-start">
          <FormField label={texts.name} error={problem ?? undefined}>
            {(controlProps) => (
              <Input
                {...controlProps}
                autoFocus
                value={name}
                maxLength={OTHER_PATHOLOGY_MAX_LENGTH}
                onChange={(event) => {
                  setName(event.target.value);
                  setProblem(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    add();
                  }
                }}
              />
            )}
          </FormField>
          <Button variant="secondary" onClick={add} className="md:mt-8">
            {texts.confirm}
          </Button>
        </div>
      ) : (
        <Button
          variant="add"
          onClick={() => setAdding(true)}
          className="w-full md:w-auto md:self-start"
        >
          <PlusIcon aria-hidden />
          {texts.add}
        </Button>
      )}
    </div>
  );
}

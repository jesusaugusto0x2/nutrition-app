import { ANTECEDENT_KEYS } from '@nutri/schemas';
import type { NutritionHistory, Patient } from '@nutri/schemas';
import { calculateAge, calculateBmi, isMinor } from '@nutri/utils';
import { EmptyState } from '@/components/ui/empty-state';
import { BmiBadge } from '@/features/consultations/components/bmi-badge';
import { t } from '@/i18n';
import {
  formatDate,
  formatQuantity,
  formatQuantityWithUnit,
} from '@/lib/format';
import { HistorySection } from './history-section';

const texts = t.nutritionHistory;

/**
 * The history of an archived patient (#130): the form's sections as plain
 * text instead of disabled fields, which read badly and which screen readers
 * skip. Antecedents show only the answered ones that apply.
 */
export function HistoryReadOnly({
  patient,
  history,
}: {
  patient: Patient;
  history: NutritionHistory | null;
}) {
  if (!history) {
    return <EmptyState>{texts.emptyReadOnly}</EmptyState>;
  }

  const { weightKg, heightM, historyDate } = history;
  const bmi =
    weightKg !== null && heightM !== null
      ? calculateBmi(weightKg, heightM)
      : null;
  const answered = ANTECEDENT_KEYS.flatMap((key) => {
    const answer = history.antecedents[key];
    return answer === 'yes' || answer === 'no' ? [{ key, answer }] : [];
  });

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-meta text-muted-foreground">
        {texts.filledOn(formatDate(historyDate))}
      </p>

      <HistorySection title={texts.weightHeight.title}>
        <dl className="m-0 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Item
            label={texts.personal.age}
            value={t.patients.age(calculateAge(patient.birthDate, historyDate))}
          />
          <Item
            label={texts.weightHeight.weight}
            value={
              weightKg === null
                ? null
                : formatQuantityWithUnit(weightKg, 'weight')
            }
          />
          <Item
            label={texts.weightHeight.height}
            value={
              heightM === null
                ? null
                : formatQuantityWithUnit(heightM, 'height')
            }
          />
          <div>
            <dt className="text-meta text-muted-foreground">
              {t.consultations.bmi}
            </dt>
            <dd className="m-0 flex flex-wrap items-center gap-2 font-bold">
              {bmi === null ? (
                t.common.notAvailable
              ) : (
                <>
                  {formatQuantity(bmi, 'bmi')}
                  <BmiBadge
                    bmi={bmi}
                    minor={isMinor(patient.birthDate, historyDate)}
                  />
                </>
              )}
            </dd>
          </div>
        </dl>
        <dl className="m-0">
          <Item label={texts.weightHeight.guide} value={history.guide} />
        </dl>
      </HistorySection>

      <HistorySection title={texts.diagnosis.title}>
        <dl className="m-0 grid gap-4 md:grid-cols-2">
          <Item
            label={texts.diagnosis.clinical}
            value={history.clinicalDiagnosis}
          />
          <Item
            label={texts.diagnosis.nutritional}
            value={history.nutritionalDiagnosis}
          />
        </dl>
      </HistorySection>

      <HistorySection title={texts.antecedents.title}>
        {answered.length === 0 ? (
          <p className="m-0">{t.forms.unanswered}</p>
        ) : (
          <dl className="m-0 grid md:grid-cols-2 md:gap-x-10">
            {answered.map(({ key, answer }) => (
              <div
                key={key}
                className="flex min-h-touch items-center justify-between gap-3 border-t border-divider"
              >
                <dt>{texts.antecedents.labels[key]}</dt>
                <dd className="m-0 font-bold">{t.common[answer]}</dd>
              </div>
            ))}
          </dl>
        )}
        {history.otherPathologies.length > 0 && (
          <dl className="m-0">
            <Item
              label={texts.otherPathologies.title}
              value={history.otherPathologies.join(', ')}
            />
          </dl>
        )}
      </HistorySection>

      {history.observations && (
        <HistorySection title={texts.observations}>
          <p className="m-0 whitespace-pre-line">{history.observations}</p>
        </HistorySection>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-meta text-muted-foreground">{label}</dt>
      <dd className="m-0 font-bold whitespace-pre-line">
        {value ?? t.common.notAvailable}
      </dd>
    </div>
  );
}

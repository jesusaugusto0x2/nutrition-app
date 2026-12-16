import type { Patient } from '@nutri/schemas';
import { calculateAge } from '@nutri/utils';
import { Link } from '@tanstack/react-router';
import { ChevronRightIcon } from 'lucide-react';
import { InitialsAvatar } from '@/components/ui/avatar';
import { buttonVariants } from '@/components/ui/button';
import { TrendBadge } from '@/components/ui/trend-badge';
import { t } from '@/i18n';
import {
  changeDirection,
  formatDate,
  formatQuantityWithUnit,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { patientFullName } from '../patient-name';

/** What a patient row shows besides the patient itself. */
export interface PatientSummary {
  patient: Pick<Patient, 'id' | 'firstName' | 'lastName' | 'birthDate'>;
  /**
   * Latest consultation, `null` before the first one. `weightKg` is `null`
   * when the caller only knows the date (recently viewed on home).
   */
  lastConsultation: { date: string; weightKg: number | null } | null;
  /** Weight change against the consultation before the latest one. */
  weightChange: number | null;
}

type RowVariant = 'list' | 'recent' | 'today' | 'search';

interface PatientRowProps {
  summary: PatientSummary;
  /**
   * `list`: patients list on phones. `recent`: recently viewed on home.
   * `today`: today's consultations (needs `kind`). `search`: search results.
   */
  variant: RowVariant;
  /** The clinic's today (`YYYY-MM-DD`), for the age. */
  today: string;
  /**
   * Consultation hour for `today`, e.g. «09:15». `null` keeps the column
   * with a dash, so a list where only some have an hour stays aligned;
   * without it there is no column.
   */
  time?: string | null;
  /** Consultation type for `today`: «Primera consulta» or «Control». */
  kind?: string;
  className?: string;
}

const containers: Record<RowVariant, string> = {
  list: 'min-h-[76px] rounded-card-sm border bg-surface px-4 py-3.5',
  recent: 'min-h-[76px] rounded-card-sm border bg-surface px-4 py-3.5',
  today: 'min-h-[72px] rounded-card-sm border bg-surface px-4 py-3.5',
  search: 'min-h-16 border-b border-divider px-4 py-2.5 last:border-0',
};

/** «34 años · Última consulta 02/06/2026». */
function ageAndLastVisit(
  { patient, lastConsultation }: PatientSummary,
  today: string,
) {
  const age = t.patients.age(calculateAge(patient.birthDate, today));
  return lastConsultation
    ? `${age} · ${t.patients.lastConsultation(formatDate(lastConsultation.date))}`
    : `${age} · ${t.patients.noConsultations}`;
}

/** «27 años · Control». */
function ageAndKind({ patient }: PatientSummary, today: string, kind?: string) {
  const age = t.patients.age(calculateAge(patient.birthDate, today));
  return kind ? `${age} · ${kind}` : age;
}

const changeColors = {
  down: 'xl:text-primary',
  up: 'xl:text-amber',
  none: '',
};

/**
 * Weight of a consultation of the day and its change. Phones: one line under
 * the name («58,4 kg · subió 1,3 kg»). From `xl`: at the end of the row, the
 * change below the weight; narrower, the two home columns leave no room.
 */
function WeightAndChange({ lastConsultation, weightChange }: PatientSummary) {
  if (lastConsultation?.weightKg == null) {
    return null;
  }
  const direction =
    weightChange === null ? null : changeDirection(weightChange, 'weight');
  return (
    <span className="text-meta text-muted-foreground xl:shrink-0 xl:text-right">
      <span className="xl:block xl:text-base xl:font-bold xl:text-foreground">
        {formatQuantityWithUnit(lastConsultation.weightKg, 'weight')}
      </span>
      {direction !== null && weightChange !== null && (
        <>
          <span className="xl:hidden"> · </span>
          <span className={changeColors[direction]}>
            {direction === 'none'
              ? t.trendInline.none
              : t.trendInline[direction](
                  formatQuantityWithUnit(Math.abs(weightChange), 'weight'),
                )}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * Spec 22: a patient in a list. The whole row links to their profile; the
 * desktop table variant is `PatientTable`.
 */
export function PatientRow({
  summary,
  variant,
  today,
  time,
  kind,
  className,
}: PatientRowProps) {
  const { patient, lastConsultation, weightChange } = summary;
  const name = patientFullName(patient);
  const showAvatar = variant === 'list' || variant === 'recent';
  const showChevron = variant !== 'recent';

  return (
    <Link
      to="/patients/$patientId"
      params={{ patientId: patient.id }}
      className={cn(
        'flex items-center gap-3.5 text-foreground no-underline transition-colors hover:border-primary hover:text-foreground',
        containers[variant],
        className,
      )}
    >
      {variant === 'today' && time !== undefined && (
        <span
          className={cn(
            'w-12 shrink-0 font-bold text-primary',
            time === null && 'font-normal text-muted-foreground',
          )}
        >
          {time ?? t.common.notAvailable}
        </span>
      )}
      {showAvatar && (
        <InitialsAvatar
          firstName={patient.firstName}
          lastName={patient.lastName}
        />
      )}
      <span
        className={cn(
          'flex min-w-0 flex-1 flex-col',
          variant === 'today' && 'xl:flex-row xl:items-center xl:gap-3.5',
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold">{name}</span>
          <span className="text-meta text-muted-foreground">
            {variant === 'today'
              ? ageAndKind(summary, today, kind)
              : ageAndLastVisit(summary, today)}
          </span>
        </span>
        {variant === 'today' && <WeightAndChange {...summary} />}
      </span>
      {variant === 'list' && lastConsultation?.weightKg != null && (
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-bold">
            {formatQuantityWithUnit(lastConsultation.weightKg, 'weight')}
          </span>
          {weightChange !== null && (
            <TrendBadge change={weightChange} quantity="weight" size="sm" />
          )}
        </span>
      )}
      {showChevron && (
        <ChevronRightIcon
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground"
        />
      )}
    </Link>
  );
}

/** Spec 22 (`tabla`): the patients list on desktop. */
export function PatientTable({
  summaries,
  today,
  className,
}: {
  summaries: readonly PatientSummary[];
  /** The clinic's today (`YYYY-MM-DD`), for the ages. */
  today: string;
  className?: string;
}) {
  const { columns } = t.patients;

  return (
    <div
      className={cn(
        'overflow-x-auto rounded-card border bg-surface',
        className,
      )}
    >
      <table className="w-full min-w-[760px] border-collapse">
        <thead>
          <tr className="border-b bg-surface-muted text-left text-sm font-bold tracking-wide text-muted-foreground uppercase [&>th]:px-4 [&>th]:py-3 [&>th:first-child]:pl-6">
            <th scope="col">{columns.patient}</th>
            <th scope="col">{columns.age}</th>
            <th scope="col">{columns.lastConsultation}</th>
            <th scope="col">{columns.currentWeight}</th>
            <th scope="col">{columns.trend}</th>
            <td />
          </tr>
        </thead>
        <tbody>
          {summaries.map(({ patient, lastConsultation, weightChange }) => {
            const name = patientFullName(patient);
            return (
              <tr
                key={patient.id}
                className="h-[76px] border-b border-divider last:border-0 [&>*]:px-4 [&>:first-child]:pl-6 [&>:last-child]:pr-6"
              >
                <th scope="row" className="text-left font-bold">
                  <span className="flex items-center gap-3.5">
                    <InitialsAvatar
                      firstName={patient.firstName}
                      lastName={patient.lastName}
                      className="size-[42px]"
                    />
                    <Link
                      to="/patients/$patientId"
                      params={{ patientId: patient.id }}
                      className="text-foreground no-underline hover:text-primary"
                    >
                      {name}
                    </Link>
                  </span>
                </th>
                <td>
                  {t.patients.age(calculateAge(patient.birthDate, today))}
                </td>
                <td>
                  {lastConsultation
                    ? formatDate(lastConsultation.date)
                    : t.common.notAvailable}
                </td>
                <td className="font-bold">
                  {lastConsultation?.weightKg != null
                    ? formatQuantityWithUnit(
                        lastConsultation.weightKg,
                        'weight',
                      )
                    : t.common.notAvailable}
                </td>
                <td>
                  {weightChange === null ? (
                    t.common.notAvailable
                  ) : (
                    <TrendBadge
                      change={weightChange}
                      quantity="weight"
                      size="sm"
                    />
                  )}
                </td>
                <td className="text-right">
                  <Link
                    to="/patients/$patientId"
                    params={{ patientId: patient.id }}
                    aria-label={t.patients.viewProfileOf(name)}
                    className={buttonVariants({ variant: 'text' })}
                  >
                    {t.patients.viewProfile}
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

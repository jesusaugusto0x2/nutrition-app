import type { Consultation } from '@nutri/schemas';
import { toMeasureChartPoints } from '@nutri/utils';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { EvolutionChart } from '@/components/ui/evolution-chart';
import { FilterChips } from '@/components/ui/filter-chips';
import { Pagination, pageWindow } from '@/components/ui/pagination';
import { useIsPatientArchived } from '@/features/patients/api';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { consultationsQueryOptions } from '../api';
import {
  columnHeader,
  type MeasureColumn,
  type MeasuredConsultation,
  measureColumns,
  type MeasureKey,
} from '../measurements';
import { RecordCards, TotalChangeCard } from './record-cards';
import { RecordsTable } from './records-table';

/** Records per page: the design shows «Mostrando 1–3 de 4 consultas». */
export const RECORDS_PER_PAGE = 3;

type ChartedColumn = MeasureColumn & { key: MeasureKey };

/**
 * Every charted measurement in the design's chart order (weight, waist,
 * hip, arm, leg), which differs from the records table's column order.
 */
const chartOrder: readonly MeasureKey[] = [
  'weightKg',
  'waistCm',
  'hipCm',
  'armCm',
  'legCm',
];
const chartedColumns = chartOrder.map(
  (key) => measureColumns.find((column) => column.key === key) as ChartedColumn,
);
const weightColumn = chartedColumns[0];
const lengthColumns = chartedColumns.slice(1);

/**
 * Control de medidas tab (§9.5): the evolution of weight and every
 * measurement, then every consultation with its change against the one
 * before and the total change. Phones chart one measurement at a time,
 * chosen with chips; wider screens chart weight and the four measurements
 * at once. «Editar» opens the consultation form (#79). An archived patient's
 * records are only to read (#130).
 */
export function MeasurementsTab({ patientId }: { patientId: string }) {
  const { data: consultations } = useSuspenseQuery(
    consultationsQueryOptions(patientId),
  );
  const [metric, setMetric] = useState<MeasureKey>('weightKg');
  const [page, setPage] = useState(1);
  const readOnly = useIsPatientArchived(patientId);

  if (consultations.length === 0 && readOnly) {
    return <EmptyState>{t.consultations.empty}</EmptyState>;
  }
  if (consultations.length === 0) {
    return (
      <EmptyState
        action={
          <Link
            to="/patients/$patientId/nueva-consulta"
            params={{ patientId }}
            className="inline-flex items-center gap-1 text-primary no-underline hover:text-primary-hover"
          >
            <PlusIcon aria-hidden className="size-5" />
            {t.consultations.newConsultation}
          </Link>
        }
      >
        {t.measurementsTab.empty}
      </EmptyState>
    );
  }

  const { start, end } = pageWindow(
    page,
    RECORDS_PER_PAGE,
    consultations.length,
  );
  const selected =
    chartedColumns.find((column) => column.key === metric) ?? weightColumn;

  const editAction = (consultation: MeasuredConsultation) => (
    <Link
      to="/patients/$patientId/consultas/$consultationId/editar"
      params={{ patientId, consultationId: consultation.id }}
      aria-label={t.consultations.editOf(formatDate(consultation.date))}
      className={cn(
        buttonVariants({ variant: 'secondary', size: 'sm' }),
        'text-primary',
      )}
    >
      <PencilIcon aria-hidden className="size-4" />
      {t.consultations.edit}
    </Link>
  );

  const newConsultation = (className: string) => (
    <Link
      to="/patients/$patientId/nueva-consulta"
      params={{ patientId }}
      className={cn(buttonVariants({ size: 'md' }), className)}
    >
      <PlusIcon aria-hidden />
      {t.consultations.newConsultation}
    </Link>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Phones: one chart at a time. */}
      <section
        aria-labelledby="measurements-evolution"
        className="flex flex-col gap-3.5 md:hidden"
      >
        <h2 id="measurements-evolution" className="m-0 text-section font-bold">
          {t.measurementsTab.evolution}
        </h2>
        <FilterChips
          label={t.measurementsTab.metricPicker}
          options={chartedColumns.map((column) => ({
            value: column.key,
            label: column.label,
          }))}
          value={selected.key}
          onChange={setMetric}
        />
        <MetricChart
          consultations={consultations}
          column={selected}
          size="lg"
        />
      </section>

      {/* Wider screens: weight and the four measurements at once. */}
      <div className="hidden flex-col gap-5 md:flex">
        <MetricChart
          consultations={consultations}
          column={weightColumn}
          size="lg"
          title={t.patients.summary.weightEvolution}
        />
        <div className="grid grid-cols-2 gap-5">
          {lengthColumns.map((column) => (
            <MetricChart
              key={column.key}
              consultations={consultations}
              column={column}
              size="md"
            />
          ))}
        </div>
      </div>

      <section
        aria-labelledby="measurements-records"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="measurements-records"
              className="m-0 text-section font-bold"
            >
              {t.consultations.records}
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              {t.measurementsTab.recordsHint}
            </p>
          </div>
          {!readOnly && newConsultation('hidden md:inline-flex')}
        </div>

        <RecordCards
          consultations={consultations}
          range={[start, end]}
          editAction={readOnly ? undefined : editAction}
          className="md:hidden"
        />
        <TotalChangeCard consultations={consultations} className="md:hidden" />
        <div className="hidden overflow-hidden rounded-card border bg-surface md:block">
          <RecordsTable
            consultations={consultations}
            range={[start, end]}
            editAction={readOnly ? undefined : editAction}
          />
        </div>

        <Pagination
          page={page}
          perPage={RECORDS_PER_PAGE}
          total={consultations.length}
          items={t.consultations.items}
          onPageChange={setPage}
        />
      </section>

      {!readOnly && newConsultation('w-full md:hidden')}
    </div>
  );
}

function MetricChart({
  consultations,
  column,
  size,
  title = columnHeader(column),
}: {
  consultations: readonly Consultation[];
  column: ChartedColumn;
  size: 'lg' | 'md';
  title?: string;
}) {
  const points = toMeasureChartPoints(consultations, column.key);
  if (points.length === 0) {
    return (
      <EmptyState>{t.measurementsTab.noMetricRecords(column.label)}</EmptyState>
    );
  }
  return (
    <EvolutionChart
      title={title}
      points={points}
      quantity={column.quantity}
      size={size}
    />
  );
}

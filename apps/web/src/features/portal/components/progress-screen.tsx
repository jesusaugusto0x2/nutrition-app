import {
  type PortalConsultation,
  type PortalProfile,
  todayIsoDate,
} from '@nutri/schemas';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { EvolutionChart } from '@/components/ui/evolution-chart';
import { FilterChips } from '@/components/ui/filter-chips';
import { Pagination, pageWindow } from '@/components/ui/pagination';
import {
  RecordCards,
  TotalChangeCard,
} from '@/features/consultations/components/record-cards';
import { RecordsTable } from '@/features/consultations/components/records-table';
import {
  columnHeader,
  latestHeight,
} from '@/features/consultations/measurements';
import { t } from '@/i18n';
import { formatQuantityWithUnit } from '@/lib/format';
import { portalProgressQueryOptions } from '../api';
import { isGuardian, isMinorProfile } from '../profiles';
import {
  type PortalChartColumn,
  type PortalMetricKey,
  portalChartColumns,
  portalChartPoints,
  portalRecordColumns,
} from '../progress';
import { PediatricNote, ReadOnlyFooter } from './portal-notes';

/** As in the staff tab: «Mostrando 1–3 de 4 consultas». */
const RECORDS_PER_PAGE = 3;

/**
 * Portal «Progreso»: every chart and every consultation of the active
 * profile with its change against the one before, the total change and
 * pagination — the staff «Control de medidas» without any edit control.
 * Minors also see their height, as a chart and a column.
 */
export function ProgressScreen({
  profile,
  today = todayIsoDate(),
}: {
  profile: PortalProfile;
  today?: string;
}) {
  const {
    data: { consultations },
  } = useSuspenseQuery(portalProgressQueryOptions(profile.patientId));
  const [metric, setMetric] = useState<PortalMetricKey>('weightKg');
  const [page, setPage] = useState(1);

  const guardian = isGuardian(profile);
  const minor = isMinorProfile(profile, today);
  const charts = portalChartColumns(minor);
  const columns = portalRecordColumns(minor);
  const [weightChart, ...otherCharts] = charts;
  const selected = charts.find((c) => c.key === metric) ?? weightChart;
  const height = latestHeight(consultations);

  const subtitle = [
    t.portal.home.consultations(consultations.length),
    // A minor's height changes: it is a column, not a fixed figure.
    !minor && height !== null
      ? t.portal.progress.height(formatQuantityWithUnit(height, 'height'))
      : null,
    t.portal.readOnly,
  ]
    .filter(Boolean)
    .join(' · ');

  const { start, end } = pageWindow(
    page,
    RECORDS_PER_PAGE,
    consultations.length,
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
          {guardian
            ? t.portal.progress.titleGuardian(profile.firstName)
            : t.portal.progress.titleSelf}
        </h1>
        <p className="m-0 text-muted-foreground">{subtitle}</p>
      </header>

      {minor && <PediatricNote />}

      {consultations.length === 0 || !weightChart || !selected ? (
        <EmptyState>
          {guardian
            ? t.portal.home.emptyGuardian(profile.firstName)
            : t.portal.home.emptySelf}
        </EmptyState>
      ) : (
        <>
          {/* Phones: one chart at a time. */}
          <section
            aria-labelledby="portal-evolution"
            className="flex flex-col gap-3.5 md:hidden"
          >
            <h2 id="portal-evolution" className="m-0 text-section font-bold">
              {t.portal.progress.evolution}
            </h2>
            <FilterChips
              label={t.portal.progress.metricPicker}
              options={charts.map((c) => ({ value: c.key, label: c.label }))}
              value={selected.key}
              onChange={setMetric}
            />
            <MetricChart
              consultations={consultations}
              column={selected}
              size="lg"
            />
          </section>

          {/* Wider screens: every chart at once. */}
          <div className="hidden flex-col gap-5 md:flex">
            <MetricChart
              consultations={consultations}
              column={weightChart}
              size="lg"
              title={t.portal.progress.weightEvolution}
            />
            <div className="grid grid-cols-2 gap-5">
              {otherCharts.map((column) => (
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
            aria-labelledby="portal-records"
            className="flex flex-col gap-3"
          >
            <div>
              <h2 id="portal-records" className="m-0 text-section font-bold">
                {t.portal.progress.consultations}
              </h2>
              <p className="m-0 text-sm text-muted-foreground">
                {t.portal.progress.recordsHint}
              </p>
            </div>

            <RecordCards
              consultations={consultations}
              columns={columns}
              range={[start, end]}
              className="md:hidden"
            />
            <TotalChangeCard
              consultations={consultations}
              columns={columns}
              className="md:hidden"
            />
            <div className="hidden overflow-x-auto rounded-card border bg-surface md:block">
              <RecordsTable
                consultations={consultations}
                columns={columns}
                range={[start, end]}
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
        </>
      )}

      <ReadOnlyFooter guardian={guardian} />
    </div>
  );
}

function MetricChart({
  consultations,
  column,
  size,
  title = columnHeader(column),
}: {
  consultations: readonly PortalConsultation[];
  column: PortalChartColumn;
  size: 'lg' | 'md';
  title?: string;
}) {
  const points = portalChartPoints(consultations, column.key);
  if (points.length === 0) {
    return (
      <EmptyState>{t.portal.progress.noMetricRecords(column.label)}</EmptyState>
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

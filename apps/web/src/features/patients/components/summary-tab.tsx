import {
  daysBetween,
  summarizeWeightEvolution,
  toWeightChartPoints,
} from '@nutri/utils';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PlusIcon } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { EvolutionChart } from '@/components/ui/evolution-chart';
import { StatCard } from '@/components/ui/stat-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useClinicToday } from '@/features/auth/use-clinic-today';
import { t } from '@/i18n';
import {
  changeDirection,
  formatDate,
  formatPercentChange,
  formatQuantity,
  formatQuantityChange,
  formatQuantityWithUnit,
} from '@/lib/format';
import { consultationsQueryOptions } from '@/features/consultations/api';
import { nutritionHistoryQueryOptions } from '@/features/nutrition-history/api';
import { useIsPatientArchived } from '../api';
import { DiagnosesCard } from './diagnoses-card';
import { MeasureChangesCard } from './measure-changes-card';
import { PortalAccessCard } from '@/features/portal-access/components/portal-access-card';

/**
 * Resumen tab (§9.2): the operational snapshot of the patient — initial
 * and current weight, total change with its percentage, the weight chart,
 * the latest consultation, the change of each measurement (#116) and the
 * diagnoses written in the nutrition history (#88), then the portal access
 * card (#92), which also shows under the empty state. The consultation list
 * stays below it (see `PatientProfile`).
 */
export function SummaryTab({ patientId }: { patientId: string }) {
  const today = useClinicToday();
  const { data: consultations } = useSuspenseQuery(
    consultationsQueryOptions(patientId),
  );
  const {
    data: { history },
  } = useSuspenseQuery(nutritionHistoryQueryOptions(patientId));

  const archived = useIsPatientArchived(patientId);

  const summary = summarizeWeightEvolution(consultations);
  if (!summary) {
    // Access to the portal does not depend on having consultations.
    return (
      <div className="space-y-5">
        {archived ? (
          <EmptyState>{t.consultations.empty}</EmptyState>
        ) : (
          <EmptyStateWithAction patientId={patientId} />
        )}
        <PortalAccessCard patientId={patientId} />
      </div>
    );
  }

  const last = consultations[0];
  const totalDirection = changeDirection(summary.changeKg, 'weight');

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={t.patients.summary.initialWeight}
          value={formatQuantityWithUnit(summary.initial.weightKg, 'weight')}
          context={pointContext(summary.initial.date, summary.initial.bmi)}
        />
        <StatCard
          label={t.patients.summary.currentWeight}
          value={formatQuantityWithUnit(summary.current.weightKg, 'weight')}
          context={pointContext(summary.current.date, summary.current.bmi)}
        />
        <StatCard
          label={t.consultations.totalChange}
          value={formatQuantityChange(summary.changeKg, 'weight')}
          context={`${formatPercentChange(summary.changePercent)} ${t.patients.summary.vsInitial}`}
          variant={totalDirection === 'none' ? 'normal' : totalDirection}
        />
      </div>

      <EvolutionChart
        size="summary"
        points={toWeightChartPoints(consultations)}
        quantity="weight"
        title={t.patients.summary.weightEvolution}
        action={
          <Link
            to="/patients/$patientId/control-medidas"
            params={{ patientId }}
            className="text-sm font-bold text-primary no-underline hover:text-primary-hover"
          >
            {t.consultations.viewMeasurements}
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{t.consultations.latest}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <span className="font-bold">{formatDate(last.date)}</span>
            <span className="text-muted-foreground">
              {t.patients.summary.daysSince(daysBetween(last.date, today))}
            </span>
            <span className="text-muted-foreground">
              {t.patients.summary.consultationsTotal(consultations.length)}
            </span>
          </div>
          {last.notes && (
            <p className="m-0 whitespace-pre-line border-t border-divider pt-3">
              {last.notes}
            </p>
          )}
        </CardContent>
      </Card>

      <MeasureChangesCard consultations={consultations} />

      <DiagnosesCard history={history} />
      <PortalAccessCard patientId={patientId} />
    </div>
  );
}

function EmptyStateWithAction({ patientId }: { patientId: string }) {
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
      {t.patients.summary.empty}
    </EmptyState>
  );
}

function pointContext(date: string, bmi: number | null): string {
  return bmi === null
    ? formatDate(date)
    : `${formatDate(date)} · ${t.consultations.bmi} ${formatQuantity(bmi, 'bmi')}`;
}

import { type PortalProfile, todayIsoDate } from '@nutri/schemas';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { EmptyState } from '@/components/ui/empty-state';
import { EvolutionChart } from '@/components/ui/evolution-chart';
import { StatCard } from '@/components/ui/stat-card';
import { t } from '@/i18n';
import {
  changeDirection,
  formatDate,
  formatQuantity,
  formatQuantityChange,
  formatQuantityWithUnit,
  unitOf,
} from '@/lib/format';
import { portalProgressQueryOptions } from '../api';
import { fullName, isGuardian, isMinorProfile } from '../profiles';
import { portalChartPoints, summarizeHome } from '../progress';
import { PediatricNote, ReadOnlyFooter } from './portal-notes';

/**
 * Portal «Inicio»: greeting, the four cards (current weight, total change,
 * BMI, latest consultation), the weight chart and where the data comes
 * from. Read-only: nothing here edits.
 */
export function HomeScreen({
  profile,
  accountName,
  today = todayIsoDate(),
}: {
  profile: PortalProfile;
  /** The signed-in user's name: a guardian is greeted, not the child. */
  accountName: string;
  today?: string;
}) {
  const {
    data: { consultations },
  } = useSuspenseQuery(portalProgressQueryOptions(profile.patientId));
  const guardian = isGuardian(profile);
  const summary = summarizeHome(consultations, today);
  const greetingName = guardian
    ? (accountName.trim().split(/\s+/)[0] ?? accountName)
    : profile.firstName;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
          {t.portal.home.greeting(greetingName)}
        </h1>
        <p className="m-0 text-muted-foreground">
          {guardian
            ? t.portal.home.guardianIntro(fullName(profile), profile.clinicName)
            : t.portal.home.selfIntro(profile.clinicName)}
        </p>
      </header>

      {summary ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard
              dense
              label={t.portal.home.currentWeight}
              value={formatQuantityWithUnit(summary.current.weightKg, 'weight')}
              context={t.portal.home.consultationOf(
                formatDate(summary.current.date),
              )}
            />
            <TotalChangeStat
              totalChange={summary.totalChange}
              guardian={guardian}
            />
            <StatCard
              dense
              label={t.portal.home.bmi}
              value={
                summary.bmi === null
                  ? t.common.notAvailable
                  : formatQuantity(summary.bmi, 'bmi')
              }
              context={
                summary.bmi === null ? t.portal.home.noBmi : unitOf('bmi')
              }
            />
            <StatCard
              dense
              label={t.portal.home.lastConsultation}
              value={formatDate(summary.latest.date)}
              context={`${t.portal.home.daysAgo(summary.latest.daysAgo)} · ${t.portal.home.consultations(summary.latest.count)}`}
            />
          </div>

          {isMinorProfile(profile, today) && <PediatricNote />}

          <EvolutionChart
            size="summary"
            points={portalChartPoints(consultations, 'weightKg')}
            quantity="weight"
            title={t.portal.home.weightEvolution}
            action={
              <Link
                to="/portal/progreso"
                search={true}
                className="inline-flex min-h-touch items-center text-sm font-bold text-primary no-underline hover:text-primary-hover"
              >
                {guardian
                  ? t.portal.home.viewProgressGuardian(profile.firstName)
                  : t.portal.home.viewProgressSelf}
              </Link>
            }
          />
        </>
      ) : (
        <>
          <EmptyState>
            {guardian
              ? t.portal.home.emptyGuardian(profile.firstName)
              : t.portal.home.emptySelf}
          </EmptyState>
          {isMinorProfile(profile, today) && <PediatricNote />}
        </>
      )}

      <ReadOnlyFooter guardian={guardian} />
    </div>
  );
}

function TotalChangeStat({
  totalChange,
  guardian,
}: {
  totalChange: { changeKg: number; since: string } | null;
  guardian: boolean;
}) {
  if (!totalChange) {
    return (
      <StatCard
        dense
        label={t.portal.home.totalChange}
        value={t.common.notAvailable}
        context={t.portal.home.noChangeYet}
      />
    );
  }

  const direction = changeDirection(totalChange.changeKg, 'weight');
  const phrases = guardian
    ? t.portal.home.changeGuardian
    : t.portal.home.changeSelf;
  const amount = formatQuantityWithUnit(
    Math.abs(totalChange.changeKg),
    'weight',
  );
  const phrase =
    direction === 'none' ? phrases.none : phrases[direction](amount);

  return (
    <StatCard
      dense
      label={t.portal.home.totalChange}
      value={formatQuantityChange(totalChange.changeKg, 'weight')}
      context={t.portal.home.changeSince(phrase, formatDate(totalChange.since))}
      variant={direction === 'none' ? 'normal' : direction}
    />
  );
}

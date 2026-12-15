import type { HomeRecentPatient, HomeTodayConsultation } from '@nutri/schemas';
import {
  keepPreviousData,
  useQuery,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PlusIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { SearchInput } from '@/components/ui/search-input';
import { patientListQueryOptions } from '@/features/patients/api';
import {
  PatientRow,
  type PatientSummary,
} from '@/features/patients/components/patient-row';
import { t } from '@/i18n';
import { formatDate, formatTime } from '@/lib/format';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { cn } from '@/lib/utils';
import { homeQueryOptions } from '../api';
import { greetingFor } from '../greeting';

/** How long typing must pause before the search asks the API. */
export const HOME_SEARCH_DEBOUNCE_MS = 300;

/**
 * On wider screens each section is a card and its rows are divided by
 * lines (design §7, desktop); phones keep one card per row.
 */
const sectionClass =
  'flex flex-col gap-3 md:rounded-card md:border md:bg-surface md:p-6';
const desktopRowClass =
  'md:min-h-0 md:rounded-none md:border-0 md:border-t md:border-divider md:bg-transparent md:px-0';

/**
 * §7: the nutritionist's start screen. The date is the clinic's «today» as
 * the API computed it, so the list and its heading never disagree; the
 * greeting follows the device's hour.
 */
export function HomeScreen() {
  const { data: home } = useSuspenseQuery(homeQueryOptions());
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim(), HOME_SEARCH_DEBOUNCE_MS);

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <p className="m-0 text-meta text-muted-foreground">
          {t.home.today(formatDate(home.date))}
        </p>
        <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
          {greetingFor(new Date().getHours())}
        </h1>
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-end">
        <FormField label={t.home.search} className="md:flex-1">
          {(control) => (
            <SearchInput
              {...control}
              placeholder={t.home.searchPlaceholder}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
        </FormField>
        <Link
          to="/patients/new"
          className={cn(buttonVariants({ size: 'lg' }), 'w-full md:w-auto')}
        >
          <PlusIcon aria-hidden />
          {t.patients.newPatient}
        </Link>
      </div>

      {query && <SearchResults query={query} today={home.date} />}

      <div className="grid items-start gap-5 md:grid-cols-2">
        <TodaySection
          date={home.date}
          consultations={home.todayConsultations}
          count={home.todayCount}
        />
        <RecentSection
          today={home.date}
          patients={home.recentPatients}
          patientCount={home.patientCount}
        />
      </div>
    </section>
  );
}

function SearchResults({ query, today }: { query: string; today: string }) {
  // While the next search is in flight the previous result stays.
  const { data: patients = [], isPending } = useQuery({
    ...patientListQueryOptions(query),
    placeholderData: keepPreviousData,
  });

  if (isPending) {
    return null;
  }
  if (patients.length === 0) {
    return (
      <EmptyState
        action={<Link to="/patients/new">{t.patients.newPatient}</Link>}
      >
        {t.patients.noMatches(query)}
      </EmptyState>
    );
  }
  return (
    <section
      aria-label={t.home.searchResults}
      className="overflow-hidden rounded-card-sm border bg-surface"
    >
      <p className="sr-only" aria-live="polite">
        {t.patients.searchCount(patients.length, query)}
      </p>
      <ul className="m-0 list-none p-0">
        {patients.map((item) => (
          <li key={item.id}>
            <PatientRow
              variant="search"
              today={today}
              summary={{
                patient: item,
                lastConsultation: item.lastConsultation,
                weightChange: item.trendWeightKg,
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="m-0 text-section font-bold">
      {children}
    </h2>
  );
}

function TodaySection({
  date,
  consultations,
  count,
}: {
  date: string;
  consultations: readonly HomeTodayConsultation[];
  count: number;
}) {
  // No hour column when nothing in the list has one.
  const showTimes = consultations.some(({ time }) => time !== null);
  return (
    <section aria-labelledby="home-today" className={sectionClass}>
      <div className="flex items-baseline justify-between gap-3">
        <SectionHeading id="home-today">{t.home.todayTitle}</SectionHeading>
        {count > 0 && (
          <span className="text-meta text-muted-foreground">
            {t.home.todayCount(count)}
          </span>
        )}
      </div>
      {consultations.length === 0 ? (
        <EmptyState>{t.home.todayEmpty}</EmptyState>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:gap-0">
            {consultations.map((consultation) => (
              <li key={consultation.id}>
                <PatientRow
                  variant="today"
                  today={date}
                  summary={todaySummary(date, consultation)}
                  time={showTimes ? hourOf(consultation) : undefined}
                  kind={t.consultations.types[consultation.type]}
                  className={desktopRowClass}
                />
              </li>
            ))}
          </ul>
          <p className="m-0 hidden border-t border-divider pt-3.5 text-meta text-muted-foreground md:block">
            {t.home.todayHint}
          </p>
        </>
      )}
    </section>
  );
}

function RecentSection({
  today,
  patients,
  patientCount,
}: {
  today: string;
  patients: readonly HomeRecentPatient[];
  patientCount: number;
}) {
  return (
    <section aria-labelledby="home-recent" className={sectionClass}>
      <SectionHeading id="home-recent">{t.home.recentTitle}</SectionHeading>
      {patients.length === 0 ? (
        <EmptyState>{t.home.recentEmpty}</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:gap-0">
          {patients.map((patient) => (
            <li key={patient.id}>
              <PatientRow
                variant="recent"
                today={today}
                summary={recentSummary(patient)}
                className={desktopRowClass}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 md:border-t md:border-divider md:pt-4">
        <Link to="/patients" className="font-bold">
          {t.home.allPatients(patientCount)}
        </Link>
      </p>
    </section>
  );
}

function hourOf({ time }: HomeTodayConsultation): string | null {
  return time === null ? null : formatTime(time);
}

function todaySummary(
  date: string,
  consultation: HomeTodayConsultation,
): PatientSummary {
  return {
    patient: consultation.patient,
    lastConsultation: { date, weightKg: consultation.weightKg },
    weightChange: consultation.weightChangeKg,
  };
}

function recentSummary(patient: HomeRecentPatient): PatientSummary {
  return {
    patient,
    lastConsultation: patient.lastConsultationDate
      ? { date: patient.lastConsultationDate, weightKg: null }
      : null,
    weightChange: null,
  };
}

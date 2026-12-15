import type { PatientListItem } from '@nutri/schemas';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArchiveIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { SearchInput } from '@/components/ui/search-input';
import { useClinicToday } from '@/features/auth/use-clinic-today';
import { t } from '@/i18n';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { cn } from '@/lib/utils';
import { archivedPatientsQueryOptions, patientListQueryOptions } from '../api';
import { ArchivedNotice } from './archived-notice';
import { PatientRow, PatientTable, type PatientSummary } from './patient-row';

/** How long typing must pause before the list asks the API again. */
export const SEARCH_DEBOUNCE_MS = 300;

function toSummary(item: PatientListItem): PatientSummary {
  return {
    patient: item,
    lastConsultation: item.lastConsultation,
    weightChange: item.trendWeightKg,
  };
}

/**
 * §8: the clinic's patients, most recent consultation first. The search
 * runs on the server (`q`), so it matches the same accent-insensitive rule
 * as every other client of the API. Phones get cards, desktop a table.
 * Archived patients are one link away, below the list (#130).
 */
export function PatientList() {
  const today = useClinicToday();
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  // The route loader fills the unfiltered list; while a search is in
  // flight the previous result stays on screen instead of a spinner.
  const { data: patients = [] } = useQuery({
    ...patientListQueryOptions(query || undefined),
    placeholderData: keepPreviousData,
  });
  const summaries = patients.map(toSummary);
  // Only for the count in the link, which works without it.
  const { data: archived } = useQuery(archivedPatientsQueryOptions());

  const newPatientAction = (
    <Link to="/patients/new">{t.patients.newPatient}</Link>
  );

  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
            {t.patients.listTitle}
          </h1>
          <p className="m-0 text-meta text-muted-foreground" aria-live="polite">
            {query
              ? t.patients.searchCount(patients.length, query)
              : t.patients.listCount(patients.length)}
          </p>
        </div>
        <Link
          to="/patients/new"
          aria-label={t.patients.newPatient}
          className={cn(buttonVariants({ size: 'icon' }), 'md:hidden')}
        >
          <PlusIcon aria-hidden />
        </Link>
        <Link
          to="/patients/new"
          className={cn(
            buttonVariants({ size: 'lg' }),
            'hidden md:inline-flex',
          )}
        >
          <PlusIcon aria-hidden />
          {t.patients.newPatient}
        </Link>
      </div>
      <FormField label={t.patients.search} className="max-w-[560px]">
        {(control) => (
          <SearchInput
            {...control}
            placeholder={t.patients.searchPlaceholder}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        )}
      </FormField>
      {summaries.length === 0 ? (
        <EmptyState action={newPatientAction}>
          {query ? t.patients.noMatches(query) : t.patients.empty}
        </EmptyState>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:hidden">
            {summaries.map((summary) => (
              <li key={summary.patient.id}>
                <PatientRow summary={summary} variant="list" today={today} />
              </li>
            ))}
          </ul>
          <PatientTable
            summaries={summaries}
            today={today}
            className="hidden md:block"
          />
        </>
      )}
      <Link
        to="/patients/archivados"
        className="flex min-h-12 w-fit items-center gap-2 self-center font-bold text-muted-foreground underline underline-offset-3 md:self-start"
      >
        <ArchiveIcon aria-hidden className="size-5" />
        {archived
          ? t.patients.archived.linkWithCount(archived.length)
          : t.patients.archived.link}
      </Link>
      <ArchivedNotice />
    </section>
  );
}

import type { PatientListItem } from '@nutri/schemas';
import { calculateAge } from '@nutri/utils';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArchiveIcon, ChevronRightIcon, RotateCcwIcon } from 'lucide-react';
import { useState } from 'react';
import { BackLink } from '@/components/navigation/back-link';
import { InitialsAvatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyPage } from '@/components/ui/empty-state';
import { FloatingNotice, FormAlert } from '@/components/ui/notice';
import { useCanManagePatients } from '@/features/auth/clinic-role';
import { useClinicToday } from '@/features/auth/use-clinic-today';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { archivedPatientsQueryOptions } from '../api';
import { useRestorePatient } from '../archive';
import { patientFullName } from '../patient-name';
import { RestorePatientDialog } from './archive-dialogs';

const texts = t.patients.archived;

/**
 * «Archivados» (#130): patients hidden from everyday use, most recent
 * consultation first (the API's order), with the way back. Assistants see
 * the same list without «Restaurar». Restoring stays here, so several
 * patients can be restored in a row.
 */
export function ArchivedPatients() {
  const { data: patients } = useSuspenseQuery(archivedPatientsQueryOptions());
  const canRestore = useCanManagePatients();
  const today = useClinicToday();
  const restore = useRestorePatient();
  // Kept after the dialog closes, so its title does not empty while closing.
  const [selected, setSelected] = useState<PatientListItem | null>(null);
  const [confirming, setConfirming] = useState(false);

  const askToRestore = canRestore
    ? (patient: PatientListItem) => {
        restore.reset();
        setSelected(patient);
        setConfirming(true);
      }
    : undefined;

  return (
    <section className="flex flex-col gap-5">
      <BackLink to="/patients" label={t.patients.backToList} />
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
          {texts.title}
        </h1>
        <p className="m-0 text-meta text-muted-foreground">
          {patients.length === 0
            ? texts.none
            : `${texts.count(patients.length)} · ${canRestore ? texts.hint : texts.hintReadOnly}`}
        </p>
      </div>

      {restore.isError && (
        <FormAlert title={t.patients.restore.failed}>
          {t.patients.restore.tryAgain}
        </FormAlert>
      )}

      {patients.length === 0 ? (
        <EmptyPage
          icon={ArchiveIcon}
          title={texts.emptyTitle}
          action={
            <Link
              to="/patients"
              className={cn(
                buttonVariants({ variant: 'secondary' }),
                'text-primary hover:text-primary',
              )}
            >
              {t.patients.backToList}
            </Link>
          }
        >
          {texts.emptyDescription}
        </EmptyPage>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0 md:hidden">
            {patients.map((patient) => (
              <li key={patient.id}>
                <ArchivedCard
                  patient={patient}
                  today={today}
                  onRestore={askToRestore}
                />
              </li>
            ))}
          </ul>
          <ArchivedTable
            patients={patients}
            today={today}
            onRestore={askToRestore}
            className="hidden md:block"
          />
        </>
      )}

      {selected && (
        <RestorePatientDialog
          patient={selected}
          open={confirming}
          onOpenChange={setConfirming}
          busy={restore.isPending}
          onConfirm={() =>
            restore.mutate(selected.id, {
              onSettled: () => setConfirming(false),
            })
          }
        />
      )}

      {restore.isSuccess && (
        <FloatingNotice>
          {t.patients.restore.done(patientFullName(restore.data))}
        </FloatingNotice>
      )}
    </section>
  );
}

interface ArchivedRowProps {
  patient: PatientListItem;
  /** The clinic's today, for the age. */
  today: string;
  /** Opens the confirmation; without it the row is only to read. */
  onRestore?: (patient: PatientListItem) => void;
}

function RestoreButton({
  patient,
  onRestore,
  className,
}: {
  patient: PatientListItem;
  onRestore: (patient: PatientListItem) => void;
  className?: string;
}) {
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={t.patients.restore.actionOf(patientFullName(patient))}
      onClick={() => onRestore(patient)}
      className={cn('text-primary hover:text-primary', className)}
    >
      <RotateCcwIcon aria-hidden />
      {t.patients.restore.action}
    </Button>
  );
}

function archivedDate(patient: PatientListItem): string {
  return patient.archivedAt
    ? formatDate(patient.archivedAt)
    : t.common.notAvailable;
}

/** Phones: the row opens the profile, the button restores. */
export function ArchivedCard({ patient, today, onRestore }: ArchivedRowProps) {
  return (
    <article className="flex flex-col gap-3 rounded-card-sm border bg-surface p-4">
      <Link
        to="/patients/$patientId"
        params={{ patientId: patient.id }}
        className="flex items-center gap-3.5 text-foreground no-underline hover:text-foreground"
      >
        <InitialsAvatar
          firstName={patient.firstName}
          lastName={patient.lastName}
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-lg font-bold">{patientFullName(patient)}</span>
          <span className="text-meta text-muted-foreground">
            {t.patients.age(calculateAge(patient.birthDate, today))} ·{' '}
            {texts.archivedOnDate(patient.sex, archivedDate(patient))}
          </span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground"
        />
      </Link>
      {onRestore && (
        <RestoreButton
          patient={patient}
          onRestore={onRestore}
          className="w-full"
        />
      )}
    </article>
  );
}

export function ArchivedTable({
  patients,
  today,
  onRestore,
  className,
}: {
  patients: readonly PatientListItem[];
  today: string;
  onRestore?: (patient: PatientListItem) => void;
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
      <table className="w-full min-w-[640px] border-collapse">
        <thead>
          <tr className="border-b bg-surface-muted text-left text-sm font-bold tracking-wide text-muted-foreground uppercase [&>*]:px-4 [&>*]:py-3 [&>:first-child]:pl-6">
            <th scope="col">{columns.patient}</th>
            <th scope="col">{columns.age}</th>
            <th scope="col">{texts.archivedOn}</th>
            <td />
          </tr>
        </thead>
        <tbody>
          {patients.map((patient) => {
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
                <td>{archivedDate(patient)}</td>
                <td>
                  <span className="flex items-center justify-end gap-3">
                    <Link
                      to="/patients/$patientId"
                      params={{ patientId: patient.id }}
                      aria-label={t.patients.viewProfileOf(name)}
                      className={buttonVariants({ variant: 'text' })}
                    >
                      {t.patients.viewProfile}
                    </Link>
                    {onRestore && (
                      <RestoreButton patient={patient} onRestore={onRestore} />
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

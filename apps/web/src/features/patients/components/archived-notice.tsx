import { useQuery } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { RotateCcwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FloatingNotice } from '@/components/ui/notice';
import { t } from '@/i18n';
import { patientQueryOptions } from '../api';
import { useRestorePatient } from '../archive';
import { patientFullName } from '../patient-name';

/**
 * The notice for the patient this history entry says was just archived, if
 * any. It reads the location here, with `select`, and not in the list: a
 * list that re-renders on every navigation would refetch its patients on the
 * way out of an ended session, after the cache was cleared.
 */
export function ArchivedNotice() {
  const patientId = useLocation({
    select: (location) => location.state.archivedPatientId,
  });
  return patientId ? (
    <PatientArchivedNotice key={patientId} patientId={patientId} />
  ) : null;
}

/**
 * «Laura Méndez se archivó» on the list the user lands on, with «Restaurar»
 * as an undo (no second confirmation). The history entry carries only the
 * id; the name comes from the patient's cached profile. Coming back to the
 * entry after the patient was restored elsewhere shows nothing.
 */
function PatientArchivedNotice({ patientId }: { patientId: string }) {
  const { data: patient } = useQuery(patientQueryOptions(patientId));
  const restore = useRestorePatient();
  const { archive, restore: restoreTexts } = t.patients;

  if (!patient) {
    return null;
  }
  const name = patientFullName(patient);
  if (restore.isSuccess) {
    return <FloatingNotice>{restoreTexts.done(name)}</FloatingNotice>;
  }
  if (patient.archivedAt === null) {
    return null;
  }
  return (
    <FloatingNotice
      description={
        restore.isError
          ? `${restoreTexts.failed} ${restoreTexts.tryAgain}`
          : archive.doneDescription
      }
      action={
        <Button
          variant="text"
          disabled={restore.isPending}
          onClick={() => restore.mutate(patientId)}
          className="px-3 text-base text-primary-soft underline underline-offset-3 hover:text-primary-foreground disabled:text-primary-foreground-muted"
        >
          <RotateCcwIcon aria-hidden className="size-4.5" />
          {restoreTexts.action}
        </Button>
      }
    >
      {archive.done(name)}
    </FloatingNotice>
  );
}

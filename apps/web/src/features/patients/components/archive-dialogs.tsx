import type { Patient } from '@nutri/schemas';
import { useQuery } from '@tanstack/react-query';
import { SmartphoneIcon } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { portalAccessQueryOptions } from '@/features/portal-access/api';
import { t } from '@/i18n';
import { patientFullName } from '../patient-name';

interface ArchiveDialogProps {
  patient: Pick<Patient, 'id' | 'firstName' | 'lastName' | 'sex'>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  busy: boolean;
}

/**
 * The line about the portal, only when somebody has access: archiving hides
 * the patient there too. It is extra information, so the dialog neither
 * waits for it nor reports a failure to load it.
 */
function usePortalNote(patientId: string, open: boolean, text: string) {
  const { data: accesses } = useQuery({
    ...portalAccessQueryOptions(patientId),
    enabled: open,
  });
  return accesses && accesses.length > 0
    ? { icon: SmartphoneIcon, text }
    : undefined;
}

/** «¿Archivar a Laura Méndez?»: not a danger action, it can be undone. */
export function ArchivePatientDialog({
  patient,
  ...dialog
}: ArchiveDialogProps) {
  const { archive } = t.patients;
  const note = usePortalNote(
    patient.id,
    dialog.open,
    archive.confirmPortal(patient.sex),
  );
  return (
    <ConfirmDialog
      {...dialog}
      tone="primary"
      title={archive.confirmTitle(patientFullName(patient))}
      note={note}
      confirmLabel={archive.confirm}
      cancelLabel={archive.cancel}
    >
      {archive.confirmDescription(patient.sex)}
    </ConfirmDialog>
  );
}

export function RestorePatientDialog({
  patient,
  ...dialog
}: ArchiveDialogProps) {
  const { archive, restore } = t.patients;
  const note = usePortalNote(patient.id, dialog.open, restore.confirmPortal);
  return (
    <ConfirmDialog
      {...dialog}
      tone="primary"
      title={restore.confirmTitle(patientFullName(patient))}
      note={note}
      confirmLabel={restore.action}
      cancelLabel={archive.cancel}
    >
      {restore.confirmDescription}
    </ConfirmDialog>
  );
}

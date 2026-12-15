import { calculateAge } from '@nutri/utils';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { ArchiveIcon, ChevronLeft, PencilIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { ActionMenu, type ActionMenuItem } from '@/components/ui/action-menu';
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  FloatingNotice,
  FormAlert,
  SuccessNotice,
} from '@/components/ui/notice';
import { useCanManagePatients } from '@/features/auth/clinic-role';
import { useClinicToday } from '@/features/auth/use-clinic-today';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { patientQueryOptions } from '../api';
import { useArchivePatient, useRestorePatient } from '../archive';
import { patientFullName } from '../patient-name';
import { ArchivePatientDialog, RestorePatientDialog } from './archive-dialogs';
import { ArchivedBanner } from './archived-banner';
import { PatientTabs, type ProfileTab } from './patient-tabs';

/**
 * Shared frame of the four profile tabs (spec 5): back link, flash
 * notice, patient card and the tab bar around the tab's own content.
 * Form screens (edit, new consultation) stay outside this frame.
 *
 * «Más acciones» archives the patient (#130) and leaves for the list. An
 * archived patient's frame says so on top and offers only «Restaurar»; the
 * tabs read the same flag (`useIsPatientArchived`) to hide their own edits.
 */
export function PatientShell({
  patientId,
  active,
  children,
}: {
  patientId: string;
  active: ProfileTab;
  children: ReactNode;
}) {
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId));
  const today = useClinicToday();
  // Set by a save on its way here; it lives only in this history entry, so
  // later visits do not show it.
  const { state } = useLocation();
  const noticeText =
    state.notice === 'patient-created'
      ? t.patients.form.created
      : state.notice === 'consultation-saved'
        ? t.consultations.saved
        : state.notice === 'consultation-deleted'
          ? t.consultations.deleted
          : null;

  const navigate = useNavigate();
  const canManage = useCanManagePatients();
  const archive = useArchivePatient();
  const restore = useRestorePatient();
  const [confirming, setConfirming] = useState<'archive' | 'restore' | null>(
    null,
  );
  const failure = archive.isError
    ? t.patients.archive.failed
    : restore.isError
      ? t.patients.restore.failed
      : null;
  const ask = (action: 'archive' | 'restore') => {
    archive.reset();
    restore.reset();
    setConfirming(action);
  };
  const closeDialog = () => setConfirming(null);

  const actions: ActionMenuItem[] = [
    {
      label: t.patients.editPatient,
      icon: PencilIcon,
      link: (props) => (
        <Link
          to="/patients/$patientId/edit"
          params={{ patientId }}
          {...props}
        />
      ),
    },
  ];
  if (canManage) {
    actions.push({
      label: t.patients.archive.action,
      icon: ArchiveIcon,
      onSelect: () => ask('archive'),
    });
  }

  const details = [
    [t.patients.birthDate, formatDate(patient.birthDate)],
    [t.patients.phone, patient.phone ?? t.common.notAvailable],
    [t.patients.address, patient.address ?? t.common.notAvailable],
  ] as const;

  return (
    <div className="space-y-6">
      <Link
        to={patient.archivedAt ? '/patients/archivados' : '/patients'}
        className="text-muted-foreground inline-flex items-center gap-1 text-sm"
      >
        <ChevronLeft aria-hidden className="size-4" />
        {patient.archivedAt
          ? t.patients.archived.backToArchived
          : t.patients.backToList}
      </Link>

      {noticeText && <SuccessNotice>{noticeText}</SuccessNotice>}
      {failure && (
        <FormAlert title={failure}>{t.patients.restore.tryAgain}</FormAlert>
      )}
      {patient.archivedAt && (
        <ArchivedBanner
          archivedAt={patient.archivedAt}
          sex={patient.sex}
          canRestore={canManage}
          onRestore={() => ask('restore')}
        />
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle className="text-xl">
              {patientFullName(patient)}
            </CardTitle>
            <p className="text-muted-foreground text-sm">
              {t.patients.age(calculateAge(patient.birthDate, today))} ·{' '}
              {t.patients.sex[patient.sex]}
            </p>
          </div>
          {!patient.archivedAt && (
            <CardAction>
              <ActionMenu
                label={t.patients.moreActions}
                title={patientFullName(patient)}
                closeLabel={t.patients.closeMenu}
                items={actions}
              />
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <PatientTabs patientId={patientId} active={active} />

      {children}

      <ArchivePatientDialog
        patient={patient}
        open={confirming === 'archive'}
        onOpenChange={closeDialog}
        busy={archive.isPending}
        onConfirm={() =>
          archive.mutate(patientId, {
            onSuccess: () =>
              void navigate({
                to: '/patients',
                state: { archivedPatientId: patientId },
              }),
            onError: closeDialog,
          })
        }
      />
      <RestorePatientDialog
        patient={patient}
        open={confirming === 'restore'}
        onOpenChange={closeDialog}
        busy={restore.isPending}
        onConfirm={() => restore.mutate(patientId, { onSettled: closeDialog })}
      />
      {restore.isSuccess && (
        <FloatingNotice>
          {t.patients.restore.done(patientFullName(patient))}
        </FloatingNotice>
      )}
    </div>
  );
}

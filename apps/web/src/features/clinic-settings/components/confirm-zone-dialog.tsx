import { ChevronRightIcon } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormAlert } from '@/components/ui/notice';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { clockIn } from '@/lib/time-zone';
import { useMinute } from '@/lib/use-minute';
import { type Zone, zoneLabel } from '../zones';

const { confirm } = t.clinicSettings;

/** Asks first: the change moves «hoy» for everyone in the clinic. */
export function ConfirmZoneDialog({
  open,
  from,
  to,
  saving,
  failed,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  from: Zone;
  to: Zone;
  saving: boolean;
  failed: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const now = useMinute();
  const { time, date } = clockIn(to.id, now);
  return (
    <ConfirmDialog
      open={open}
      // Escape or a click outside must not hide a change being saved.
      onOpenChange={() => !saving && onCancel()}
      tone="primary"
      title={confirm.title(zoneLabel(to, now))}
      alert={
        failed &&
        !saving && (
          <FormAlert title={confirm.failedTitle}>
            {confirm.failed(zoneLabel(from, now))}
          </FormAlert>
        )
      }
      details={
        <div className="flex flex-col gap-3 text-sm">
          <p className="m-0">{confirm.scope}</p>
          <p className="m-0 flex flex-wrap items-center gap-2 rounded-field bg-background px-3 py-2.5">
            <span>{zoneLabel(from, now)}</span>
            <ChevronRightIcon
              aria-hidden
              className="size-4 flex-none text-muted-foreground"
            />
            <span className="sr-only">{confirm.to}</span>
            <strong>{zoneLabel(to, now)}</strong>
          </p>
        </div>
      }
      confirmLabel={
        saving ? confirm.saving : failed ? confirm.retry : confirm.action
      }
      cancelLabel={confirm.cancel}
      busy={saving}
      onConfirm={onConfirm}
    >
      {confirm.effect(to.city)} <strong>{confirm.wholeTeam}</strong>.{' '}
      {confirm.nowThere} <strong>{confirm.now(time, formatDate(date))}</strong>.
    </ConfirmDialog>
  );
}

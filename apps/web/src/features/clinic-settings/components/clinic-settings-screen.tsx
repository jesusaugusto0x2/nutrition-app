import type { AuthMembership } from '@nutri/schemas';
import { Building2Icon, ClockIcon, GlobeIcon, LockIcon } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { FloatingNotice } from '@/components/ui/notice';
import { useMembership } from '@/features/auth/use-membership';
import { t } from '@/i18n';
import { formatDate } from '@/lib/format';
import { clockIn } from '@/lib/time-zone';
import { useMinute } from '@/lib/use-minute';
import { cn } from '@/lib/utils';
import { useUpdateClinicSettings } from '../api';
import { type Zone, zoneLabel, zoneOf } from '../zones';
import { ConfirmZoneDialog } from './confirm-zone-dialog';
import { ZonePicker } from './zone-picker';

const texts = t.clinicSettings;

/** How long the notice and the highlighted card stay after saving. */
const SAVED_NOTICE_MS = 5000;

/**
 * «Consultorio» (#142): the clinic's settings, one card each. Only the time
 * zone can change, and only the owner changes it; the rest of the team reads
 * it, so everyone knows which zone rules «hoy».
 */
export function ClinicSettingsScreen() {
  const membership = useMembership();
  return membership && <ClinicSettings membership={membership} />;
}

function ClinicSettings({ membership }: { membership: AuthMembership }) {
  const [justSaved, setJustSaved] = useState(false);
  const zone = zoneOf(membership.timeZone);

  useEffect(() => {
    if (!justSaved) {
      return;
    }
    const timeout = setTimeout(() => setJustSaved(false), SAVED_NOTICE_MS);
    return () => clearTimeout(timeout);
  }, [justSaved]);

  return (
    <section className="mx-auto flex w-full max-w-[880px] flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 font-heading text-display font-medium md:text-display-lg">
          {texts.title}
        </h1>
        <p className="m-0 text-sm text-muted-foreground">
          {texts.subtitle(membership.clinicName)}
        </p>
      </div>
      <SettingsCard icon={Building2Icon} title={texts.data}>
        <dl className="m-0 grid grid-cols-[120px_1fr] gap-x-3 text-meta">
          <dt className="text-muted-foreground">{texts.name}</dt>
          <dd className="m-0 font-bold break-words">{membership.clinicName}</dd>
        </dl>
      </SettingsCard>
      <SettingsCard
        icon={ClockIcon}
        title={texts.timeZone}
        className={cn(
          'transition-shadow',
          justSaved && 'border-primary ring-3 ring-primary-soft',
        )}
      >
        <ZoneNow zone={zone} />
        <p className="m-0 text-sm">{texts.purpose}</p>
        {membership.role === 'owner' ? (
          <>
            <p className="m-0 text-sm text-muted-foreground">{texts.origin}</p>
            <ChangeZone
              current={zone}
              onStart={() => setJustSaved(false)}
              onSaved={() => setJustSaved(true)}
            />
          </>
        ) : (
          <p className="m-0 flex items-start gap-2 rounded-field bg-background px-3.5 py-3 text-sm">
            <LockIcon aria-hidden className="mt-px size-4.5 flex-none" />
            {texts.ownerOnly}
          </p>
        )}
      </SettingsCard>
      {justSaved && (
        <FloatingNotice description={texts.savedHint(zone.city)}>
          {texts.saved}
        </FloatingNotice>
      )}
    </section>
  );
}

function SettingsCard({
  icon: Icon,
  title,
  className,
  children,
}: {
  icon: typeof ClockIcon;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn('gap-3.5', className)}>
      <CardTitle className="flex items-center gap-2.5">
        <Icon aria-hidden className="size-5.5 flex-none text-primary" />
        {title}
      </CardTitle>
      {children}
    </Card>
  );
}

/** The zone with the time there, so the owner can tell whether it is right. */
function ZoneNow({ zone }: { zone: Zone }) {
  const now = useMinute();
  const { time, date } = clockIn(zone.id, now);
  return (
    <div className="flex flex-col gap-1">
      <p className="m-0 text-[22px] leading-snug font-bold">
        {zoneLabel(zone, now)}
      </p>
      <p className="m-0">
        {texts.now.before} <strong className="tabular-nums">{time}</strong>{' '}
        {texts.now.between} <strong>{formatDate(date)}</strong>.
      </p>
    </div>
  );
}

/** «Cambiar zona horaria»: choose, confirm, save. */
function ChangeZone({
  current,
  onStart,
  onSaved,
}: {
  current: Zone;
  onStart: () => void;
  onSaved: () => void;
}) {
  const [picking, setPicking] = useState(false);
  // Kept after the dialog closes, so its text does not change while closing.
  const [chosen, setChosen] = useState<Zone | null>(null);
  const [confirming, setConfirming] = useState(false);
  const save = useUpdateClinicSettings();

  function closeAll() {
    setConfirming(false);
    setPicking(false);
  }

  return (
    <ZonePicker
      open={picking}
      onOpenChange={(open) => {
        if (open) {
          onStart();
        }
        setPicking(open);
      }}
      trigger={
        <Button
          variant="secondary"
          className="text-primary hover:text-primary max-md:w-full md:self-start"
        />
      }
      triggerLabel={
        <>
          <GlobeIcon aria-hidden className="size-5" />
          {texts.change}
        </>
      }
      current={current}
      onPick={(zone) => {
        save.reset();
        setChosen(zone);
        setConfirming(true);
      }}
    >
      {chosen && (
        <ConfirmZoneDialog
          open={confirming}
          from={current}
          to={chosen}
          saving={save.isPending}
          failed={save.isError}
          onCancel={() => {
            // After a failure, cancelling gives the change up; before it,
            // it goes back to choose another zone.
            if (save.isError) {
              closeAll();
            } else {
              setConfirming(false);
            }
          }}
          onConfirm={() =>
            save.mutate(
              { timeZone: chosen.id },
              {
                onSuccess: () => {
                  closeAll();
                  onSaved();
                },
              },
            )
          }
        />
      )}
    </ZonePicker>
  );
}

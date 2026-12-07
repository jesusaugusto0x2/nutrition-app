import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import type { PortalProfile } from '@nutri/schemas';
import { XIcon } from 'lucide-react';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { t } from '@/i18n';
import { cn } from '@/lib/utils';
import { ProfileOption } from './profile-option';

interface SwitcherProps {
  profiles: readonly PortalProfile[];
  active: PortalProfile;
  /** Extra classes for the «Cambiar» trigger. */
  triggerClassName?: string;
}

/** Every profile, the active one first-class; each opens the same screen. */
function ProfileList({
  profiles,
  active,
  onSelect,
}: {
  profiles: readonly PortalProfile[];
  active: PortalProfile;
  onSelect: () => void;
}) {
  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {profiles.map((profile) => (
          <li key={profile.patientId}>
            <ProfileOption
              profile={profile}
              to="."
              active={profile.patientId === active.patientId}
              onSelect={onSelect}
            />
          </li>
        ))}
      </ul>
      <p className="m-0 text-sm">{t.portal.profiles.missing}</p>
    </>
  );
}

const triggerClass = (variant: 'text' | 'secondary', className?: string) =>
  cn(
    buttonVariants({ variant, size: 'sm' }),
    'shrink-0 cursor-pointer',
    className,
  );

/**
 * Desktop: «Cambiar» opens the profile list in a popover under the
 * active-profile row of the sidebar.
 */
export function ProfileSwitcherPopover({
  profiles,
  active,
  triggerClassName,
}: SwitcherProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={t.portal.profiles.changeLabel(active.firstName)}
        className={triggerClass('text', triggerClassName)}
      >
        {t.portal.profiles.change}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-20"
        >
          <Popover.Popup
            aria-label={t.portal.profiles.switcherTitle}
            className="flex w-[min(380px,calc(100vw-24px))] flex-col gap-3 rounded-card border bg-popover p-4 text-popover-foreground shadow-popover outline-none"
          >
            <p className="m-0 text-[13px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
              {t.portal.profiles.switcherTitle}
            </p>
            <ProfileList
              profiles={profiles}
              active={active}
              onSelect={() => setOpen(false)}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Phones: «Cambiar» opens the profile list in a bottom sheet. */
export function ProfileSwitcherSheet({
  profiles,
  active,
  triggerClassName,
}: SwitcherProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={t.portal.profiles.changeLabel(active.firstName)}
        className={triggerClass('secondary', triggerClassName)}
      >
        {t.portal.profiles.change}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/40" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col gap-3.5 overflow-y-auto rounded-t-card border bg-surface px-5 pt-2.5 pb-7 shadow-popover outline-none">
          <span
            aria-hidden
            className="h-[5px] w-11 self-center rounded-full bg-input"
          />
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="m-0 text-section font-bold">
              {t.portal.profiles.switcherTitle}
            </Dialog.Title>
            <Dialog.Close
              aria-label={t.portal.profiles.close}
              className={cn(
                buttonVariants({ variant: 'text', size: 'sm' }),
                'min-w-touch cursor-pointer px-0',
              )}
            >
              <XIcon aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <ProfileList
            profiles={profiles}
            active={active}
            onSelect={() => setOpen(false)}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

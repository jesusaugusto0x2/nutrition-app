import type { PortalProfile } from '@nutri/schemas';
import { ChartLineIcon, HouseIcon, UserRoundIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BottomNav } from '@/components/navigation/bottom-nav';
import { Brand } from '@/components/navigation/brand';
import type { NavItem, NavKey } from '@/components/navigation/nav-items';
import { Sidebar } from '@/components/navigation/sidebar';
import { InitialsAvatar, initialsOf } from '@/components/ui/avatar';
import { SidebarAccount } from '@/features/auth/components/signed-in-account';
import { t } from '@/i18n';
import { cn } from '@/lib/utils';

/** Inicio · Progreso · Mi cuenta, on both the sidebar and the bottom bar. */
export const portalNavItems: readonly NavItem[] = [
  {
    key: 'home',
    label: t.portal.nav.home,
    icon: HouseIcon,
    to: '/portal/inicio',
  },
  {
    key: 'progress',
    label: t.portal.nav.progress,
    icon: ChartLineIcon,
    to: '/portal/progreso',
  },
  {
    key: 'account',
    label: t.portal.nav.account,
    icon: UserRoundIcon,
    to: '/portal/cuenta',
  },
];

/** «NR» for «Nutrición Rojas»: first letters of the first two words. */
export function clinicInitials(clinicName: string): string {
  const [first = '', second = ''] = clinicName.trim().split(/\s+/);
  return initialsOf(first, second);
}

/** The clinic as a rounded square with its initials. Decorative. */
function ClinicBadge({
  clinicName,
  className,
}: {
  clinicName: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-nav bg-primary font-bold text-primary-foreground select-none',
        className,
      )}
    >
      {clinicInitials(clinicName)}
    </span>
  );
}

/**
 * Desktop: the active profile's clinic and who invited the account, under
 * the brand. #96 turns it into the profile switcher.
 */
export function ClinicBlock({ profile }: { profile: PortalProfile }) {
  return (
    <section
      aria-label={t.portal.profile.label}
      className="flex items-center gap-3 rounded-card-sm bg-background px-3 py-3"
    >
      <ClinicBadge clinicName={profile.clinicName} className="size-11" />
      <div className="flex min-w-0 flex-col">
        <span className="font-bold break-words">{profile.clinicName}</span>
        <span className="text-sm text-muted-foreground">
          {profile.invitedByName ?? t.portal.profile.unknownInviter}
        </span>
      </div>
    </section>
  );
}

/**
 * Phones: whose data is on screen and in which clinic, above the content.
 * Without a «Cambiar» action: the switcher comes with #96.
 */
export function ProfileChip({
  profile,
  className,
}: {
  profile: PortalProfile;
  className?: string;
}) {
  return (
    <section
      aria-label={t.portal.profile.label}
      className={cn(
        'flex min-h-touch items-center gap-3 rounded-card-sm border bg-surface px-3 py-2',
        className,
      )}
    >
      <InitialsAvatar
        firstName={profile.firstName}
        lastName={profile.lastName}
      />
      <div className="flex min-w-0 flex-col">
        <span className="font-bold">{profile.firstName}</span>
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <ClinicBadge
            clinicName={profile.clinicName}
            className="size-5 text-[10px]"
          />
          <span className="truncate">{profile.clinicName}</span>
        </span>
      </div>
    </section>
  );
}

/**
 * Layout of every portal screen: sidebar with the clinic block and the
 * account on desktop; on phones the profile chip on top, the bottom bar
 * below and sign-out on «Mi cuenta». Links keep `?patient=`.
 */
export function PortalShell({
  profile,
  activeKey,
  children,
}: {
  profile: PortalProfile;
  activeKey?: NavKey;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-wrap">
      <Sidebar
        items={portalNavItems}
        activeKey={activeKey}
        keepSearch
        comingSoon={false}
        brandSubtitle={null}
        header={<ClinicBlock profile={profile} />}
        account={<SidebarAccount />}
        className="hidden md:flex md:flex-[1_1_var(--spacing-sidebar)]"
      />
      <div className="flex min-w-0 flex-[999_1_560px] flex-col">
        <header className="flex flex-col gap-3 px-5 pt-5 md:hidden">
          <Brand variant="compact" />
          <ProfileChip profile={profile} />
        </header>
        <main className="flex-1 px-5 py-6 md:px-12 md:py-7">
          <div className="mx-auto max-w-content">{children}</div>
        </main>
        <BottomNav
          items={portalNavItems}
          activeKey={activeKey}
          keepSearch
          className="md:hidden"
        />
      </div>
    </div>
  );
}

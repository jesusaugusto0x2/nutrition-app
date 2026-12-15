import { useLocation } from '@tanstack/react-router';
import { bottomNavItemClass } from '@/components/navigation/bottom-nav';
import { useAccount } from '../use-account';
import { AccountMenu } from './account-menu';
import { AccountPanel } from './account-panel';

/*
 * The account panel and menu wired to the session, one per place they sit
 * in. Each renders nothing once the user is signed out. `staff` adds what
 * only the clinic app has: «Consultorio», and «Mi portal» for accounts that
 * also have portal profiles.
 */

interface SignedInAccountProps {
  staff?: boolean;
}

/** Foot of the desktop sidebar. */
export function SidebarAccount({ staff = false }: SignedInAccountProps) {
  const account = useAccount();
  if (!account) {
    return null;
  }
  const { hasPortalProfiles, clinicName, ...panel } = account;
  return (
    <AccountPanel
      {...panel}
      clinicName={staff ? clinicName : undefined}
      portalLink={staff && hasPortalProfiles}
    />
  );
}

/** Last cell of the phone bottom bar. */
export function BottomNavAccount({ staff = false }: SignedInAccountProps) {
  const account = useAccount();
  const onSettings = useLocation({
    select: ({ pathname }) => pathname === '/consultorio',
  });
  if (!account) {
    return null;
  }
  const { hasPortalProfiles, clinicName, ...panel } = account;
  return (
    <AccountMenu
      {...panel}
      clinicName={staff ? clinicName : undefined}
      portalLink={staff && hasPortalProfiles}
      current={onSettings}
      side="top"
      triggerClassName={bottomNavItemClass}
    />
  );
}

import { bottomNavItemClass } from '@/components/navigation/bottom-nav';
import { useAccount } from '../use-account';
import { AccountMenu } from './account-menu';
import { AccountPanel } from './account-panel';

/*
 * The account panel and menu wired to the session, one per place they sit
 * in. Each renders nothing once the user is signed out. `portalLink` (the
 * staff app) adds «Mi portal» for accounts that also have portal profiles.
 */

/** Foot of the desktop sidebar. */
export function SidebarAccount({
  portalLink = false,
}: {
  portalLink?: boolean;
}) {
  const account = useAccount();
  if (!account) {
    return null;
  }
  const { hasPortalProfiles, ...panel } = account;
  return (
    <AccountPanel {...panel} portalLink={portalLink && hasPortalProfiles} />
  );
}

/** Last cell of the phone bottom bar. */
export function BottomNavAccount({
  portalLink = false,
}: {
  portalLink?: boolean;
}) {
  const account = useAccount();
  if (!account) {
    return null;
  }
  const { hasPortalProfiles, ...panel } = account;
  return (
    <AccountMenu
      {...panel}
      portalLink={portalLink && hasPortalProfiles}
      side="top"
      triggerClassName={bottomNavItemClass}
    />
  );
}

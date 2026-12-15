import { useQuery } from '@tanstack/react-query';
import { meQueryOptions, useSignOut } from './api';
import type { AccountPanelProps } from './components/account-panel';

/**
 * The signed-in user and the sign-out action, for the account panel and
 * menu. `me` is already cached by the layout guard. It answers `null` while
 * signing out: `endSession` marks the user signed out before the layout
 * unmounts, and the panel then renders nothing. `hasPortalProfiles` says
 * whether the account can open the portal (for «Mi portal» in the staff
 * app), and `clinicName` names the clinic it works in, if any.
 */
export function useAccount():
  | (Omit<AccountPanelProps, 'clinicName'> & {
      hasPortalProfiles: boolean;
      clinicName: string | undefined;
    })
  | null {
  const { data: me } = useQuery(meQueryOptions());
  const signOut = useSignOut();

  if (!me) {
    return null;
  }
  return {
    name: me.user.name,
    email: me.user.email,
    onSignOut: () => signOut.mutate(),
    signingOut: signOut.isPending,
    failed: signOut.isError,
    hasPortalProfiles: me.patientAccess.length > 0,
    clinicName: me.memberships[0]?.clinicName,
  };
}

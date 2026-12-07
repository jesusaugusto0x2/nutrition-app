import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { meQueryOptions } from '@/features/auth/api';
import { useAccount } from '@/features/auth/use-account';
import { AccountScreen } from '@/features/portal/components/account-screen';
import { usePortalProfiles } from '@/features/portal/use-portal-profiles';

/** Account data comes from /api/auth/me, cached by the layout guard. */
export const Route = createFileRoute('/_portal/portal/cuenta')({
  component: PortalAccount,
});

function PortalAccount() {
  const { profiles, active } = usePortalProfiles();
  const { data: me } = useQuery(meQueryOptions());
  const account = useAccount();

  // Both answer null while signing out, before the layout unmounts.
  if (!active || !me || !account) {
    return null;
  }
  return (
    <AccountScreen
      user={me.user}
      signInMethods={me.signInMethods}
      profiles={profiles}
      activeId={active.patientId}
      onSignOut={account.onSignOut}
      signingOut={account.signingOut}
      signOutFailed={account.failed}
    />
  );
}

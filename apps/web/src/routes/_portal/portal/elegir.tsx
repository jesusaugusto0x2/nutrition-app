import { createFileRoute } from '@tanstack/react-router';
import { AuthLayout } from '@/features/auth/components/auth-layout';
import { useAccount } from '@/features/auth/use-account';
import { ProfileChooser } from '@/features/portal/components/profile-chooser';
import { usePortalProfiles } from '@/features/portal/use-portal-profiles';

/** «¿A quién quieres ver?», without the portal shell (the layout skips it). */
export const Route = createFileRoute('/_portal/portal/elegir')({
  component: ChooseProfile,
});

function ChooseProfile() {
  const { profiles } = usePortalProfiles();
  const account = useAccount();
  // Null while signing out, before the page unmounts.
  if (!account) {
    return null;
  }
  return (
    <AuthLayout>
      <ProfileChooser
        profiles={profiles}
        email={account.email}
        onSignOut={account.onSignOut}
        signingOut={account.signingOut}
      />
    </AuthLayout>
  );
}

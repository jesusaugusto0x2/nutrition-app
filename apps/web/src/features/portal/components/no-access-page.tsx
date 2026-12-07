import { AuthLayout } from '@/features/auth/components/auth-layout';
import { useAccount } from '@/features/auth/use-account';
import { NoAccessScreen } from './no-access-screen';

/** «Sin acceso» wired to the session, in the sign-in pages' layout. */
export function NoAccessPage() {
  const account = useAccount();
  // Null while signing out, before the page unmounts.
  if (!account) {
    return null;
  }
  return (
    <AuthLayout>
      <NoAccessScreen
        email={account.email}
        onSignOut={account.onSignOut}
        signingOut={account.signingOut}
        failed={account.failed}
      />
    </AuthLayout>
  );
}

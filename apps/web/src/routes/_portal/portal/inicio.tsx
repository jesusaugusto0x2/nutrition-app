import { createFileRoute } from '@tanstack/react-router';
import { useAccount } from '@/features/auth/use-account';
import { prefetchActiveProgress } from '@/features/portal/api';
import { HomeScreen } from '@/features/portal/components/home-screen';
import { usePortalProfiles } from '@/features/portal/use-portal-profiles';

export const Route = createFileRoute('/_portal/portal/inicio')({
  loaderDeps: ({ search }) => ({ patient: search.patient }),
  loader: ({ context, deps }) =>
    prefetchActiveProgress(context.queryClient, deps.patient),
  component: PortalHome,
});

function PortalHome() {
  const { active } = usePortalProfiles();
  const account = useAccount();
  return (
    active && (
      <HomeScreen
        key={active.patientId}
        profile={active}
        accountName={account?.name ?? ''}
      />
    )
  );
}

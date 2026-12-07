import { createFileRoute } from '@tanstack/react-router';
import { prefetchActiveProgress } from '@/features/portal/api';
import { ProgressScreen } from '@/features/portal/components/progress-screen';
import { usePortalProfiles } from '@/features/portal/use-portal-profiles';

export const Route = createFileRoute('/_portal/portal/progreso')({
  loaderDeps: ({ search }) => ({ patient: search.patient }),
  loader: ({ context, deps }) =>
    prefetchActiveProgress(context.queryClient, deps.patient),
  component: PortalProgress,
});

function PortalProgress() {
  const { active } = usePortalProfiles();
  // Keyed by profile: the chart and page start over on another profile.
  return active && <ProgressScreen key={active.patientId} profile={active} />;
}

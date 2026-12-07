import { createFileRoute, Outlet } from '@tanstack/react-router';
import { EmptyState } from '@/components/ui/empty-state';
import { HeaderAccount } from '@/features/auth/components/signed-in-account';
import { requirePortalAccess } from '@/features/auth/guards';
import { portalMeQueryOptions } from '@/features/portal/api';
import { PortalShell } from '@/features/portal/components/portal-shell';
import { validatePortalSearch } from '@/features/portal/profiles';
import { usePortalProfiles } from '@/features/portal/use-portal-profiles';
import { t } from '@/i18n';

/**
 * Read-only layout for patients and guardians. `?patient=` picks the
 * profile on screen for every child route (first profile by default); the
 * loader caches the profiles, and returns nothing.
 */
export const Route = createFileRoute('/_portal')({
  validateSearch: validatePortalSearch,
  beforeLoad: ({ context, location }) =>
    requirePortalAccess(context.queryClient, location.href),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(portalMeQueryOptions());
  },
  component: PortalLayout,
});

function PortalLayout() {
  const { active } = usePortalProfiles();

  if (!active) {
    // The guard saw a grant that ended before the profiles loaded.
    // #96 replaces this with its «Sin acceso» screen.
    return (
      <main className="mx-auto flex max-w-content flex-col gap-4 px-5 py-8">
        <div className="flex justify-end">
          <HeaderAccount />
        </div>
        <EmptyState>{t.portal.noProfiles}</EmptyState>
      </main>
    );
  }

  return (
    <PortalShell profile={active}>
      <Outlet />
    </PortalShell>
  );
}

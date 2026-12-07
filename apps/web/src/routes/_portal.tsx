import {
  createFileRoute,
  Outlet,
  redirect,
  useMatchRoute,
} from '@tanstack/react-router';
import { useEffect } from 'react';
import { requirePortalAccess } from '@/features/auth/guards';
import { portalMeQueryOptions } from '@/features/portal/api';
import { NoAccessPage } from '@/features/portal/components/no-access-page';
import { PortalShell } from '@/features/portal/components/portal-shell';
import {
  readRememberedProfile,
  rememberProfile,
  selectProfile,
} from '@/features/portal/profile-selection';
import { validatePortalSearch } from '@/features/portal/profiles';
import { usePortalProfiles } from '@/features/portal/use-portal-profiles';

const CHOOSER_PATH = '/portal/elegir';

/**
 * Read-only layout for patients and guardians. Every screen shows one
 * profile, named by `?patient=`: the guard makes it explicit (the only
 * profile, the one used last on this device) or sends a multi-profile
 * account to the chooser. It only fills the Query cache and returns nothing.
 */
export const Route = createFileRoute('/_portal')({
  validateSearch: validatePortalSearch,
  beforeLoad: async ({ context, location, search }) => {
    await requirePortalAccess(context.queryClient, location.href);
    if (location.pathname === CHOOSER_PATH) {
      return;
    }
    const { profiles } = await context.queryClient.ensureQueryData(
      portalMeQueryOptions(),
    );
    const selection = selectProfile(
      profiles,
      search.patient,
      readRememberedProfile(),
    );
    if (selection.kind === 'choose') {
      throw redirect({ to: CHOOSER_PATH, replace: true });
    }
    if (
      selection.kind === 'profile' &&
      selection.patientId !== search.patient
    ) {
      const params = new URLSearchParams({ patient: selection.patientId });
      throw redirect({
        href: `${location.pathname}?${params.toString()}`,
        replace: true,
      });
    }
  },
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(portalMeQueryOptions());
  },
  component: PortalLayout,
});

function PortalLayout() {
  const { profiles, active } = usePortalProfiles();
  const onChooser = useMatchRoute()({ to: CHOOSER_PATH });

  // Opened next time without asking. Only the id is stored.
  useEffect(() => {
    if (active && !onChooser) {
      rememberProfile(active.patientId);
    }
  }, [active, onChooser]);

  if (onChooser) {
    return <Outlet />;
  }
  if (!active) {
    // Every grant ended between the guard and the profile list.
    return <NoAccessPage />;
  }
  return (
    <PortalShell profile={active} profiles={profiles}>
      <Outlet />
    </PortalShell>
  );
}

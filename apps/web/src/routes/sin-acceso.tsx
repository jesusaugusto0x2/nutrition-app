import { createFileRoute } from '@tanstack/react-router';
import { requireEndedPortalAccess } from '@/features/auth/guards';
import { NoAccessPage } from '@/features/portal/components/no-access-page';

// Outside `_portal` and `_auth` on purpose: this user is signed in but has no
// profile left, and either layout would send them somewhere else.
export const Route = createFileRoute('/sin-acceso')({
  beforeLoad: ({ context, location }) =>
    requireEndedPortalAccess(context.queryClient, location.href),
  component: NoAccessPage,
});

import { createFileRoute } from '@tanstack/react-router';
import { authConfigQueryOptions, meQueryOptions } from '@/features/auth/api';
import { invitationLookupQueryOptions } from '@/features/portal-invitation/api';
import { InvitationPage } from '@/features/portal-invitation/components/invitation-page';
import type { InvitationGoogleError } from '@/features/portal-invitation/components/invitation-signed-out';

export interface InvitationSearch {
  error?: InvitationGoogleError;
}

/** The API adds `?error=` when a Google attempt from this page failed. */
function validateInvitationSearch(
  search: Record<string, unknown>,
): InvitationSearch {
  const { error } = search;
  return {
    error: error === 'google-email' || error === 'google' ? error : undefined,
  };
}

/**
 * Opened from the portal invitation link (#93). Outside `_auth` and `_link`
 * on purpose: signed-out visitors must not be sent to the login page, and a
 * signed-in staff or portal user must stay here to accept (or to see that
 * the link is for another email). No guard: the page decides what to show.
 */
export const Route = createFileRoute('/invitacion/$token')({
  validateSearch: validateInvitationSearch,
  // Fills the TanStack Query cache only; the page reads it with `useQuery`.
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.prefetchQuery(authConfigQueryOptions()),
      context.queryClient.prefetchQuery(meQueryOptions()),
      context.queryClient.prefetchQuery(
        invitationLookupQueryOptions(params.token),
      ),
    ]);
  },
  component: InvitationRoute,
});

function InvitationRoute() {
  const { token } = Route.useParams();
  const { error } = Route.useSearch();
  return <InvitationPage token={token} googleError={error} />;
}

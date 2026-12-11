import {
  type AcceptPortalInvitationWithPassword,
  acceptedPortalInvitationSchema,
  portalInvitationLookupSchema,
} from '@nutri/schemas';
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { ApiClientError, apiClient } from '@/lib/api-client';
import { authKeys, clearSessionData, GOOGLE_SIGN_IN_PATH } from '../auth/api';

/**
 * The invitation endpoints of #132. They live under /api/auth: accepting
 * comes before any portal access (docs/portal.md, «Accepting an
 * invitation»).
 */
function invitationPath(token: string): string {
  return `/auth/portal-invitations/${encodeURIComponent(token)}`;
}

export const portalInvitationKeys = {
  lookup: (token: string) => ['portal-invitation', token] as const,
};

/**
 * What the page shows: the state of the link and, only while it is pending,
 * the invitation. The answer never depends on whether the email has an
 * account.
 */
export function invitationLookupQueryOptions(token: string) {
  return queryOptions({
    queryKey: portalInvitationKeys.lookup(token),
    queryFn: () =>
      apiClient.get(invitationPath(token), portalInvitationLookupSchema),
  });
}

/**
 * The Google sign-in that accepts the invitation: the API keeps the token in
 * its flow cookie and comes back to the portal or to this page. A plain
 * link, because the whole page has to navigate.
 */
export function googleInvitationHref(token: string): string {
  return `${GOOGLE_SIGN_IN_PATH}?invitation=${encodeURIComponent(token)}`;
}

/**
 * 202 with no body and no session: the account starts unverified, and the
 * user signs in by opening the verification email.
 */
export function useAcceptWithPassword(token: string) {
  return useMutation({
    mutationFn: (body: AcceptPortalInvitationWithPassword) =>
      apiClient.postEmpty(
        `${invitationPath(token)}/accept-with-password`,
        body,
      ),
  });
}

/**
 * Adds the profile to the signed-in account. `me` is removed afterwards so
 * the portal and `homePath()` see the new grant.
 */
export function useAcceptSignedIn(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiClient.post(
        `${invitationPath(token)}/accept`,
        undefined,
        acceptedPortalInvitationSchema,
      ),
    onSuccess: () => queryClient.removeQueries({ queryKey: authKeys.me }),
  });
}

/**
 * Signs out and stays on the invitation, which then shows the signed-out
 * form. Cleared only once the API confirmed, as `useSignOut` does.
 */
export function useSignOutHere() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.postEmpty('/auth/sign-out'),
    onSuccess: () => clearSessionData(queryClient),
  });
}

/** Why the link no longer works, from an accept attempt's error. */
export function closedStateOf(
  error: unknown,
): 'expired' | 'used' | 'invalid' | null {
  if (!(error instanceof ApiClientError)) {
    return null;
  }
  switch (error.body?.code) {
    case 'INVITATION_EXPIRED':
      return 'expired';
    case 'INVITATION_USED':
      return 'used';
    case 'INVITATION_INVALID':
      return 'invalid';
    default:
      return null;
  }
}

/** The session's email is not the invited one (D3). */
export function isEmailMismatch(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    error.body?.code === 'INVITATION_EMAIL_MISMATCH'
  );
}

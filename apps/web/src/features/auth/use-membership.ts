import type { AuthMembership } from '@nutri/schemas';
import { useQuery } from '@tanstack/react-query';
import { meQueryOptions } from './api';

/**
 * The clinic the staff user works in, with their role: the first membership,
 * the one the API uses for every request. `null` while signing out.
 */
export function useMembership(): AuthMembership | null {
  const { data: me } = useQuery(meQueryOptions());
  return me?.memberships[0] ?? null;
}

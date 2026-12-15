import type { AuthMe } from '@nutri/schemas';
import { useQuery } from '@tanstack/react-query';
import { meQueryOptions } from './api';

/**
 * Whether the signed-in member is an owner or a nutritionist: who may manage
 * portal access (D9) and archive or restore patients (#130). The API scopes
 * staff routes to the first membership, the same order `/api/auth/me` lists
 * them in. This only hides controls; the API refuses anyway.
 */
export function canManagePatients(me: AuthMe | null | undefined): boolean {
  const role = me?.memberships[0]?.role;
  return role === 'owner' || role === 'nutritionist';
}

/** `canManagePatients` for the signed-in user (`me` is already cached). */
export function useCanManagePatients(): boolean {
  const { data: me } = useQuery(meQueryOptions());
  return canManagePatients(me);
}

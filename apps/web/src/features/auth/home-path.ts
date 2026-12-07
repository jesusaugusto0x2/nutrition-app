import type { AuthMe } from '@nutri/schemas';

export type HomePath = '/inicio' | '/portal' | '/sin-acceso' | '/onboarding';

/**
 * Where a signed-in user belongs. The account kind is derived from data:
 * staff first (someone can be both a nutritionist and a patient), then portal
 * users; someone whose portal access ended (every grant revoked or its patient
 * deleted) sees «Sin acceso», never the clinic onboarding; a user with none of
 * that still has to create their clinic.
 */
export function homePath(me: AuthMe): HomePath {
  if (me.memberships.length > 0) {
    return '/inicio';
  }
  if (me.patientAccess.length > 0) {
    return '/portal';
  }
  return me.portalAccessEnded ? '/sin-acceso' : '/onboarding';
}

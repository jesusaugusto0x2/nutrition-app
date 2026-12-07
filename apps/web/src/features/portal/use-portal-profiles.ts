import type { PortalProfile } from '@nutri/schemas';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { portalMeQueryOptions } from './api';
import { resolveActiveProfile } from './profiles';

/**
 * Every profile of the caller and the one on screen, from `?patient=`. The
 * `_portal` guard has already made `patient` explicit (or sent the account
 * to the chooser), so the first-profile fallback is only a safety net.
 * `active` is `null` when no profile is left: the layout shows «Sin acceso».
 */
export function usePortalProfiles(): {
  profiles: readonly PortalProfile[];
  active: PortalProfile | null;
} {
  const { patient } = useSearch({ from: '/_portal' });
  const {
    data: { profiles },
  } = useSuspenseQuery(portalMeQueryOptions());
  return { profiles, active: resolveActiveProfile(profiles, patient) };
}

import type { PortalProfile } from '@nutri/schemas';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { portalMeQueryOptions } from './api';
import { resolveActiveProfile } from './profiles';

/**
 * Every profile of the caller and the one on screen, from `?patient=`
 * (first profile when absent or not the caller's). The `_portal` layout
 * loader has already cached the profiles. The seam for #96: its switcher
 * writes `patient`, and its «Sin acceso» screen takes over when `active`
 * is `null`.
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

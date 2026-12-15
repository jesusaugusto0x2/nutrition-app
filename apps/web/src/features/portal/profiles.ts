import { idSchema, type PortalProfile } from '@nutri/schemas';
import { calculateAge, isMinor } from '@nutri/utils';
import { todayIn } from '@/lib/time-zone';

/**
 * Search params of every portal screen. `patient` picks the active profile;
 * #96 adds the switcher and the chooser that write it.
 */
export interface PortalSearch {
  patient?: string;
}

/**
 * Keeps `patient` only when it is an id; anything else is dropped and the
 * screens fall back to the first profile. Whether the id is one of the
 * caller's profiles is decided by `resolveActiveProfile`. Always returns
 * the key: the router merges this over the raw URL params.
 */
export function validatePortalSearch(
  search: Record<string, unknown>,
): PortalSearch {
  const parsed = idSchema.safeParse(search.patient);
  return { patient: parsed.success ? parsed.data : undefined };
}

/**
 * The profile the screens show: the requested one when it is among the
 * caller's profiles, otherwise the first (the oldest grant). An id of
 * someone else's patient is never fetched: it is not in the list. `null`
 * only when there is no profile at all, which #96 turns into «Sin acceso».
 */
export function resolveActiveProfile(
  profiles: readonly PortalProfile[],
  requestedId: string | undefined,
): PortalProfile | null {
  return (
    profiles.find((profile) => profile.patientId === requestedId) ??
    profiles[0] ??
    null
  );
}

/** «Sofía Herrera». */
export function fullName(
  profile: Pick<PortalProfile, 'firstName' | 'lastName'>,
): string {
  return `${profile.firstName} ${profile.lastName}`;
}

/** The account reads about someone else (a child), not about itself. */
export function isGuardian(
  profile: Pick<PortalProfile, 'relationship'>,
): boolean {
  return profile.relationship === 'guardian';
}

/**
 * «Today» in the profile's clinic. Profiles of one account may belong to
 * clinics in different zones, so there is no single «today» in the portal.
 */
export function todayOfProfile(
  profile: Pick<PortalProfile, 'timeZone'>,
  now?: Date,
): string {
  return todayIn(profile.timeZone, now);
}

/** Whether the profile's patient is a minor today (pediatric BMI). */
export function isMinorProfile(
  profile: Pick<PortalProfile, 'birthDate' | 'timeZone'>,
  now?: Date,
): boolean {
  return isMinor(profile.birthDate, todayOfProfile(profile, now));
}

/** Age in completed years today. */
export function ageOfProfile(
  profile: Pick<PortalProfile, 'birthDate' | 'timeZone'>,
  now?: Date,
): number {
  return calculateAge(profile.birthDate, todayOfProfile(profile, now));
}
